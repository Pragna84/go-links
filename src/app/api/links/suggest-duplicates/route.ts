import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { links, namespaceMembers, namespaces } from "@/db/schema";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";
import { searchHybridLinks } from "@/lib/search";

const suggestSchema = z
  .object({
    namespaceId: z.string().uuid("Invalid namespace ID").optional(),
    destinationUrl: z.string().trim().optional().default(""),
    title: z.string().trim().optional().default(""),
    description: z.string().trim().optional().default(""),
  })
  .refine(
    (data) => data.destinationUrl.length > 0 || data.title.length > 0,
    "Provide a destinationUrl or title to check for duplicates"
  );

function normalizeUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${host}${path}${parsed.search}`.toLowerCase();
  } catch {
    return null;
  }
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

  const parsed = suggestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 }
    );
  }

  if (parsed.data.namespaceId) {
    const { errorResponse: roleError } = await requireNamespaceRole(
      user.id,
      parsed.data.namespaceId,
      ["owner", "editor", "viewer"]
    );
    if (roleError) return roleError;
  }

  const merged = new Map<
    string,
    {
      id: string;
      namespaceId: string;
      namespaceName: string;
      namespaceSlug: string;
      alias: string;
      title: string;
      destinationUrl: string;
      tags: string[];
      score: number;
      matchReasons: string[];
    }
  >();

  const targetNormalized = parsed.data.destinationUrl
    ? normalizeUrl(parsed.data.destinationUrl)
    : null;

  if (targetNormalized) {
    const filters = [eq(namespaceMembers.userId, user.id)];
    if (parsed.data.namespaceId) {
      filters.push(eq(links.namespaceId, parsed.data.namespaceId));
    }

    const accessibleLinks = await db
      .select({
        id: links.id,
        namespaceId: links.namespaceId,
        namespaceName: namespaces.name,
        namespaceSlug: namespaces.slug,
        alias: links.alias,
        title: links.title,
        destinationUrl: links.destinationUrl,
        tags: links.tags,
      })
      .from(links)
      .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
      .innerJoin(
        namespaceMembers,
        eq(namespaceMembers.namespaceId, links.namespaceId)
      )
      .where(and(...filters));

    for (const row of accessibleLinks) {
      if (normalizeUrl(row.destinationUrl) === targetNormalized) {
        merged.set(row.id, {
          ...row,
          score: 10,
          matchReasons: ["Same destination URL"],
        });
      }
    }
  }

  const textQuery = [parsed.data.title, parsed.data.description]
    .filter((s) => s.length > 0)
    .join(" ")
    .trim();

  if (textQuery.length >= 2) {
    const hybrid = await searchHybridLinks({
      userId: user.id,
      query: textQuery,
      namespaceId: parsed.data.namespaceId,
      limit: 5,
    });

    for (const item of hybrid.results) {
      const existing = merged.get(item.id);
      if (existing) {
        existing.score += item.score;
        existing.matchReasons = [
          ...new Set([...existing.matchReasons, ...item.matchReasons]),
        ];
      } else {
        merged.set(item.id, {
          id: item.id,
          namespaceId: item.namespaceId,
          namespaceName: item.namespaceName,
          namespaceSlug: item.namespaceSlug,
          alias: item.alias,
          title: item.title,
          destinationUrl: item.destinationUrl,
          tags: item.tags,
          score: item.score,
          matchReasons: item.matchReasons,
        });
      }
    }
  }

  const suggestions = [...merged.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return Response.json({ suggestions }, { status: 200 });
}
