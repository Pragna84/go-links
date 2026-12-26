import { and, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { links, namespaceMembers, namespaces } from "@/db/schema";
import { generateEmbedding } from "@/lib/embeddings";

export interface SearchLinkResult {
  id: string;
  namespaceId: string;
  namespaceName: string;
  namespaceSlug: string;
  alias: string;
  title: string;
  destinationUrl: string;
  description: string;
  tags: string[];
  score: number;
  matchReasons: string[];
}

export function buildKeywordMatchReasons(
  query: string,
  item: { alias: string; title: string; description: string; tags: string[] }
): string[] {
  const normalized = query.trim().toLowerCase();
  const words = normalized
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9_-]/g, ""))
    .filter((w) => w.length >= 2);

  const reasons: string[] = [];
  const aliasLower = item.alias.toLowerCase();
  const titleLower = item.title.toLowerCase();
  const descLower = item.description.toLowerCase();

  if (aliasLower === normalized) {
    reasons.push("Exact alias match");
  } else if (
    aliasLower.includes(normalized) ||
    words.some((w) => aliasLower.includes(w))
  ) {
    reasons.push("Matched alias");
  }

  if (words.some((w) => titleLower.includes(w))) {
    reasons.push("Matched keyword in title");
  }

  const matchedTags = item.tags.filter((tag) => {
    const t = tag.toLowerCase();
    return t.includes(normalized) || words.some((w) => t.includes(w));
  });
  if (matchedTags.length > 0) {
    reasons.push(`Matched tag: ${matchedTags.join(", ")}`);
  }

  if (words.some((w) => descLower.includes(w))) {
    reasons.push("Matched keyword in description");
  }

  if (reasons.length === 0) {
    reasons.push("Matched word stem in link text");
  }

  return reasons;
}

export async function searchKeywordLinks(params: {
  userId: string;
  query: string;
  namespaceId?: string;
  limit?: number;
}): Promise<SearchLinkResult[]> {
  const query = params.query.trim();
  const limit = params.limit ?? 20;
  const pattern = `%${query}%`;

  const searchDocument = sql`to_tsvector(
    'english',
    coalesce(${links.alias}, '') || ' ' ||
    coalesce(${links.title}, '') || ' ' ||
    coalesce(${links.description}, '') || ' ' ||
    array_to_string(${links.tags}, ' ')
  )`;
  const tsQuery = sql`plainto_tsquery('english', ${query})`;
  const ftsRank = sql<number>`ts_rank(${searchDocument}, ${tsQuery})`;
  const exactBonus = sql<number>`CASE WHEN lower(${links.alias}) = lower(${query}) THEN 2.0 WHEN ${links.alias} ILIKE ${pattern} THEN 1.0 ELSE 0.0 END`;
  const combinedScore = sql<number>`(${ftsRank} + ${exactBonus})`;

  const accessFilters = [eq(namespaceMembers.userId, params.userId)];
  if (params.namespaceId) {
    accessFilters.push(eq(links.namespaceId, params.namespaceId));
  }

  const keywordMatch = or(
    sql`${searchDocument} @@ ${tsQuery}`,
    ilike(links.alias, pattern),
    ilike(links.title, pattern),
    ilike(links.description, pattern),
    sql`array_to_string(${links.tags}, ' ') ILIKE ${pattern}`
  );

  const rows = await db
    .select({
      id: links.id,
      namespaceId: links.namespaceId,
      namespaceName: namespaces.name,
      namespaceSlug: namespaces.slug,
      alias: links.alias,
      title: links.title,
      destinationUrl: links.destinationUrl,
      description: links.description,
      tags: links.tags,
      score: combinedScore,
    })
    .from(links)
    .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
    .innerJoin(
      namespaceMembers,
      eq(namespaceMembers.namespaceId, links.namespaceId)
    )
    .where(and(...accessFilters, keywordMatch))
    .orderBy(desc(combinedScore), desc(links.updatedAt))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    score: Number(row.score),
    matchReasons: buildKeywordMatchReasons(query, row),
  }));
}

export async function searchSemanticLinks(params: {
  userId: string;
  query: string;
  namespaceId?: string;
  limit?: number;
  minSimilarity?: number;
}): Promise<SearchLinkResult[]> {
  const queryEmbedding = await generateEmbedding(params.query);
  if (!queryEmbedding) return [];

  const limit = params.limit ?? 20;
  const minSimilarity = params.minSimilarity ?? 0.52;
  const vectorLiteral = `[${queryEmbedding.join(",")}]`;
  const similarity = sql<number>`1 - (${links.embedding} <=> ${vectorLiteral}::vector)`;

  const accessFilters = [
    eq(namespaceMembers.userId, params.userId),
    isNotNull(links.embedding),
    sql`1 - (${links.embedding} <=> ${vectorLiteral}::vector) >= ${minSimilarity}`,
  ];
  if (params.namespaceId) {
    accessFilters.push(eq(links.namespaceId, params.namespaceId));
  }

  const rows = await db
    .select({
      id: links.id,
      namespaceId: links.namespaceId,
      namespaceName: namespaces.name,
      namespaceSlug: namespaces.slug,
      alias: links.alias,
      title: links.title,
      destinationUrl: links.destinationUrl,
      description: links.description,
      tags: links.tags,
      similarity,
    })
    .from(links)
    .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
    .innerJoin(
      namespaceMembers,
      eq(namespaceMembers.namespaceId, links.namespaceId)
    )
    .where(and(...accessFilters))
    .orderBy(desc(similarity))
    .limit(limit);

  return rows.map((row) => {
    const score = Number(row.similarity);
    const pct = Math.round(score * 100);
    return {
      id: row.id,
      namespaceId: row.namespaceId,
      namespaceName: row.namespaceName,
      namespaceSlug: row.namespaceSlug,
      alias: row.alias,
      title: row.title,
      destinationUrl: row.destinationUrl,
      description: row.description,
      tags: row.tags,
      score,
      matchReasons: [`Semantic meaning match (${pct}%)`],
    };
  });
}

export function mergeWithReciprocalRankFusion(
  keywordResults: SearchLinkResult[],
  semanticResults: SearchLinkResult[],
  limit = 20
): SearchLinkResult[] {
  const k = 60;
  const merged = new Map<
    string,
    { item: SearchLinkResult; rrfScore: number; reasons: Set<string> }
  >();

  keywordResults.forEach((item, index) => {
    const contribution = 1 / (k + index + 1);
    merged.set(item.id, {
      item,
      rrfScore: contribution,
      reasons: new Set(item.matchReasons),
    });
  });

  semanticResults.forEach((item, index) => {
    const contribution = 1 / (k + index + 1);
    const existing = merged.get(item.id);
    if (existing) {
      existing.rrfScore += contribution;
      for (const reason of item.matchReasons) {
        existing.reasons.add(reason);
      }
    } else {
      merged.set(item.id, {
        item,
        rrfScore: contribution,
        reasons: new Set(item.matchReasons),
      });
    }
  });

  return [...merged.values()]
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, limit)
    .map((entry) => ({
      ...entry.item,
      score: Number(entry.rrfScore.toFixed(6)),
      matchReasons: [...entry.reasons],
    }));
}

export async function searchHybridLinks(params: {
  userId: string;
  query: string;
  namespaceId?: string;
  limit?: number;
}): Promise<{
  results: SearchLinkResult[];
  keywordCount: number;
  semanticCount: number;
}> {
  const limit = params.limit ?? 20;
  const [keywordResults, semanticResults] = await Promise.all([
    searchKeywordLinks({ ...params, limit }),
    searchSemanticLinks({ ...params, limit }),
  ]);

  return {
    results: mergeWithReciprocalRankFusion(
      keywordResults,
      semanticResults,
      limit
    ),
    keywordCount: keywordResults.length,
    semanticCount: semanticResults.length,
  };
}
