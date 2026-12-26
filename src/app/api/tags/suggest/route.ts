import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  collectionLinks,
  collections,
  links,
  namespaceMembers,
} from "@/db/schema";
import { requireAuth } from "@/lib/permissions";

const querySchema = z.object({
  collectionId: z.string().uuid("Invalid collection ID").optional(),
  q: z.string().trim().max(60).optional().default(""),
});

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    collectionId: searchParams.get("collectionId") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid parameters." },
      { status: 400 }
    );
  }

  const tagCounts = new Map<string, { score: number; fromCollection: boolean }>();

  if (parsed.data.collectionId) {
    const colRows = await db
      .select({ id: collections.id, ownerId: collections.ownerId })
      .from(collections)
      .where(eq(collections.id, parsed.data.collectionId))
      .limit(1);

    const collection = colRows[0];
    if (!collection) {
      return Response.json({ error: "Collection not found." }, { status: 404 });
    }
    if (collection.ownerId !== user.id) {
      return Response.json({ error: "Forbidden." }, { status: 403 });
    }

    const colLinkRows = await db
      .select({ tags: links.tags })
      .from(collectionLinks)
      .innerJoin(links, eq(collectionLinks.linkId, links.id))
      .innerJoin(
        namespaceMembers,
        and(
          eq(namespaceMembers.namespaceId, links.namespaceId),
          eq(namespaceMembers.userId, user.id)
        )
      )
      .where(eq(collectionLinks.collectionId, parsed.data.collectionId));

    for (const row of colLinkRows) {
      for (const rawTag of row.tags) {
        const tag = rawTag.toLowerCase();
        const prev = tagCounts.get(tag) ?? { score: 0, fromCollection: true };
        tagCounts.set(tag, {
          score: prev.score + 3,
          fromCollection: true,
        });
      }
    }
  }

  const accessibleRows = await db
    .select({ tags: links.tags })
    .from(links)
    .innerJoin(
      namespaceMembers,
      and(
        eq(namespaceMembers.namespaceId, links.namespaceId),
        eq(namespaceMembers.userId, user.id)
      )
    );

  for (const row of accessibleRows) {
    for (const rawTag of row.tags) {
      const tag = rawTag.toLowerCase();
      const prev = tagCounts.get(tag) ?? { score: 0, fromCollection: false };
      tagCounts.set(tag, {
        score: prev.score + 1,
        fromCollection: prev.fromCollection,
      });
    }
  }

  const filterText = parsed.data.q.toLowerCase();

  const sorted = [...tagCounts.entries()]
    .filter(([tag]) => !filterText || tag.includes(filterText))
    .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([tag, info]) => ({
      tag,
      score: info.score,
      source: info.fromCollection ? "collection" : "accessible-links",
    }));

  return Response.json(
    {
      suggestions: sorted.map((item) => item.tag),
      details: sorted,
    },
    { status: 200 }
  );
}
