import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, isUniqueViolation } from "@/db";
import { links } from "@/db/schema";
import { buildLinkEmbeddingText, generateEmbedding } from "@/lib/embeddings";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";
import { updateLinkSchema } from "@/lib/validation";

const uuidSchema = z.string().uuid();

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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { id: linkId } = await params;
  if (!uuidSchema.safeParse(linkId).success) {
    return Response.json({ error: "Invalid link ID." }, { status: 400 });
  }

  const existing = await db
    .select({
      id: links.id,
      namespaceId: links.namespaceId,
      alias: links.alias,
      title: links.title,
      description: links.description,
      tags: links.tags,
    })
    .from(links)
    .where(eq(links.id, linkId))
    .limit(1);

  const link = existing[0];
  if (!link) {
    return Response.json({ error: "Link not found." }, { status: 404 });
  }

  const { errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    link.namespaceId,
    ["owner", "editor"]
  );
  if (roleError) return roleError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateLinkSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid update input.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const shouldReembed =
    parsed.data.alias !== undefined ||
    parsed.data.title !== undefined ||
    parsed.data.description !== undefined ||
    parsed.data.tags !== undefined;

  const nextEmbedding = shouldReembed
    ? await generateEmbedding(
        buildLinkEmbeddingText({
          alias: parsed.data.alias ?? link.alias,
          title: parsed.data.title ?? link.title,
          description: parsed.data.description ?? link.description,
          tags: parsed.data.tags ?? link.tags,
        })
      )
    : undefined;

  try {
    const [updated] = await db
      .update(links)
      .set({
        ...parsed.data,
        ...(nextEmbedding ? { embedding: nextEmbedding } : {}),
        updatedAt: new Date(),
      })
      .where(eq(links.id, linkId))
      .returning(returningLinkColumns);

    return Response.json({ link: updated }, { status: 200 });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return Response.json(
        { error: "That alias already exists in this namespace." },
        { status: 409 }
      );
    }

    console.error("Update link failed:", error);
    return Response.json(
      { error: "Could not update short link." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { id: linkId } = await params;
  if (!uuidSchema.safeParse(linkId).success) {
    return Response.json({ error: "Invalid link ID." }, { status: 400 });
  }

  const existing = await db
    .select({ id: links.id, namespaceId: links.namespaceId })
    .from(links)
    .where(eq(links.id, linkId))
    .limit(1);

  const link = existing[0];
  if (!link) {
    return Response.json({ error: "Link not found." }, { status: 404 });
  }

  const { errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    link.namespaceId,
    ["owner", "editor"]
  );
  if (roleError) return roleError;

  await db.delete(links).where(eq(links.id, linkId));
  return Response.json({ ok: true }, { status: 200 });
}
