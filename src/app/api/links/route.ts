import { desc, eq, inArray } from "drizzle-orm";
import { db, isUniqueViolation } from "@/db";
import { links, namespaceMembers, namespaces } from "@/db/schema";
import { buildLinkEmbeddingText, generateEmbedding } from "@/lib/embeddings";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";
import { createLinkSchema } from "@/lib/validation";

const linkProjection = {
  id: links.id,
  namespaceId: links.namespaceId,
  namespaceName: namespaces.name,
  namespaceSlug: namespaces.slug,
  alias: links.alias,
  title: links.title,
  destinationUrl: links.destinationUrl,
  description: links.description,
  tags: links.tags,
  createdById: links.createdById,
  createdAt: links.createdAt,
  updatedAt: links.updatedAt,
};

const returningLinkColumns = {
  id: links.id,
  namespaceId: links.namespaceId,
  alias: links.alias,
  title: links.title,
  destinationUrl: links.destinationUrl,
  description: links.description,
  tags: links.tags,
  createdById: links.createdById,
  createdAt: links.createdAt,
  updatedAt: links.updatedAt,
};

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const namespaceId = searchParams.get("namespaceId");

  if (namespaceId) {
    const { errorResponse: roleError } = await requireNamespaceRole(
      user.id,
      namespaceId,
      ["owner", "editor", "viewer"]
    );
    if (roleError) return roleError;

    const rows = await db
      .select(linkProjection)
      .from(links)
      .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
      .where(eq(links.namespaceId, namespaceId))
      .orderBy(desc(links.updatedAt));

    return Response.json({ links: rows }, { status: 200 });
  }

  const memberships = await db
    .select({ namespaceId: namespaceMembers.namespaceId })
    .from(namespaceMembers)
    .where(eq(namespaceMembers.userId, user.id));

  if (memberships.length === 0) {
    return Response.json({ links: [] }, { status: 200 });
  }

  const allowedNamespaceIds = memberships.map((m) => m.namespaceId);

  const rows = await db
    .select(linkProjection)
    .from(links)
    .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
    .where(inArray(links.namespaceId, allowedNamespaceIds))
    .orderBy(desc(links.updatedAt));

  return Response.json({ links: rows }, { status: 200 });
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

  const parsed = createLinkSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid link input.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    parsed.data.namespaceId,
    ["owner", "editor"]
  );
  if (roleError) return roleError;

  const embedding = await generateEmbedding(
    buildLinkEmbeddingText({
      alias: parsed.data.alias,
      title: parsed.data.title,
      description: parsed.data.description,
      tags: parsed.data.tags,
    })
  );

  try {
    const [created] = await db
      .insert(links)
      .values({
        namespaceId: parsed.data.namespaceId,
        alias: parsed.data.alias,
        title: parsed.data.title,
        destinationUrl: parsed.data.destinationUrl,
        description: parsed.data.description,
        tags: parsed.data.tags,
        embedding,
        createdById: user.id,
      })
      .returning(returningLinkColumns);

    return Response.json({ link: created }, { status: 201 });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return Response.json(
        { error: `Alias "${parsed.data.alias}" already exists in this namespace.` },
        { status: 409 }
      );
    }

    console.error("Create link failed:", error);
    return Response.json(
      { error: "Could not create short link." },
      { status: 500 }
    );
  }
}
