import { z } from "zod";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";
import { searchHybridLinks, searchKeywordLinks } from "@/lib/search";

const searchQuerySchema = z.object({
  q: z.string().trim().min(1, "Search query 'q' is required").max(200),
  mode: z.enum(["hybrid", "keyword"]).optional().default("hybrid"),
  namespaceId: z.string().uuid("Invalid namespace ID").optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const parsed = searchQuerySchema.safeParse({
    q: searchParams.get("q") ?? "",
    mode: searchParams.get("mode") ?? undefined,
    namespaceId: searchParams.get("namespaceId") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid search parameters." },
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

  if (parsed.data.mode === "keyword") {
    const results = await searchKeywordLinks({
      userId: user.id,
      query: parsed.data.q,
      namespaceId: parsed.data.namespaceId,
      limit: parsed.data.limit,
    });

    return Response.json(
      {
        query: parsed.data.q,
        mode: "keyword",
        count: results.length,
        results,
      },
      { status: 200 }
    );
  }

  const hybrid = await searchHybridLinks({
    userId: user.id,
    query: parsed.data.q,
    namespaceId: parsed.data.namespaceId,
    limit: parsed.data.limit,
  });

  return Response.json(
    {
      query: parsed.data.q,
      mode: "hybrid",
      count: hybrid.results.length,
      keywordCount: hybrid.keywordCount,
      semanticCount: hybrid.semanticCount,
      results: hybrid.results,
    },
    { status: 200 }
  );
}
