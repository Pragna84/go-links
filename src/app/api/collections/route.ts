import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  collectionLinks,
  collections,
  links,
  namespaceMembers,
  namespaces,
} from "@/db/schema";
import { requireAuth } from "@/lib/permissions";

const createCollectionSchema = z.object({
  name: z.string().trim().min(1, "Collection name is required").max(80),
  description: z.string().trim().max(300).optional().default(""),
});

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const userCollections = await db
    .select({
      id: collections.id,
      name: collections.name,
      description: collections.description,
      createdAt: collections.createdAt,
    })
    .from(collections)
    .where(eq(collections.ownerId, user.id))
    .orderBy(asc(collections.createdAt));

  if (userCollections.length === 0) {
    return Response.json({ collections: [] }, { status: 200 });
  }

  const collectionIds = userCollections.map((c) => c.id);

  const linkedRows = await db
    .select({
      collectionId: collectionLinks.collectionId,
      linkId: links.id,
      alias: links.alias,
      title: links.title,
      destinationUrl: links.destinationUrl,
      description: links.description,
      tags: links.tags,
      namespaceId: namespaces.id,
      namespaceName: namespaces.name,
      namespaceSlug: namespaces.slug,
    })
    .from(collectionLinks)
    .innerJoin(links, eq(collectionLinks.linkId, links.id))
    .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
    .innerJoin(
      namespaceMembers,
      and(
        eq(namespaceMembers.namespaceId, namespaces.id),
        eq(namespaceMembers.userId, user.id)
      )
    )
    .where(inArray(collectionLinks.collectionId, collectionIds))
    .orderBy(asc(collectionLinks.createdAt));

  const linksByCollection = new Map<string, typeof linkedRows>();
  for (const row of linkedRows) {
    const existing = linksByCollection.get(row.collectionId) ?? [];
    existing.push(row);
    linksByCollection.set(row.collectionId, existing);
  }

  const result = userCollections.map((c) => ({
    ...c,
    links: linksByCollection.get(c.id) ?? [],
  }));

  return Response.json({ collections: result }, { status: 200 });
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createCollectionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid collection input.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const [created] = await db
    .insert(collections)
    .values({
      ownerId: user.id,
      name: parsed.data.name,
      description: parsed.data.description,
    })
    .returning();

  return Response.json(
    { collection: { ...created, links: [] } },
    { status: 201 }
  );
}
