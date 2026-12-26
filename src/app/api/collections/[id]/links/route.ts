import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, isUniqueViolation } from "@/db";
import { collectionLinks, collections, links } from "@/db/schema";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";

const uuidSchema = z.string().uuid();
const linkBodySchema = z.object({
  linkId: z.string().uuid("Invalid link ID"),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { id: collectionId } = await params;
  if (!uuidSchema.safeParse(collectionId).success) {
    return Response.json({ error: "Invalid collection ID." }, { status: 400 });
  }

  const colRows = await db
    .select({ id: collections.id, ownerId: collections.ownerId })
    .from(collections)
    .where(eq(collections.id, collectionId))
    .limit(1);

  const collection = colRows[0];
  if (!collection) {
    return Response.json({ error: "Collection not found." }, { status: 404 });
  }
  if (collection.ownerId !== user.id) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = linkBodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid link ID." },
      { status: 400 }
    );
  }

  const linkRows = await db
    .select({ id: links.id, namespaceId: links.namespaceId })
    .from(links)
    .where(eq(links.id, parsed.data.linkId))
    .limit(1);

  const link = linkRows[0];
  if (!link) {
    return Response.json({ error: "Link not found." }, { status: 404 });
  }

  const { errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    link.namespaceId,
    ["owner", "editor", "viewer"]
  );
  if (roleError) return roleError;

  try {
    const [created] = await db
      .insert(collectionLinks)
      .values({
        collectionId,
        linkId: link.id,
      })
      .returning();

    return Response.json({ item: created }, { status: 201 });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return Response.json(
        { error: "That link is already in this collection." },
        { status: 409 }
      );
    }

    console.error("Add collection link failed:", error);
    return Response.json(
      { error: "Could not add link to collection." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { id: collectionId } = await params;
  if (!uuidSchema.safeParse(collectionId).success) {
    return Response.json({ error: "Invalid collection ID." }, { status: 400 });
  }

  const colRows = await db
    .select({ id: collections.id, ownerId: collections.ownerId })
    .from(collections)
    .where(eq(collections.id, collectionId))
    .limit(1);

  const collection = colRows[0];
  if (!collection) {
    return Response.json({ error: "Collection not found." }, { status: 404 });
  }
  if (collection.ownerId !== user.id) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  let linkId = new URL(request.url).searchParams.get("linkId");
  if (!linkId) {
    try {
      const body = (await request.json()) as { linkId?: unknown };
      if (typeof body?.linkId === "string") linkId = body.linkId;
    } catch {
      // No JSON body provided
    }
  }

  if (!linkId || !uuidSchema.safeParse(linkId).success) {
    return Response.json({ error: "Valid linkId is required." }, { status: 400 });
  }

  await db
    .delete(collectionLinks)
    .where(
      and(
        eq(collectionLinks.collectionId, collectionId),
        eq(collectionLinks.linkId, linkId)
      )
    );

  return Response.json({ ok: true }, { status: 200 });
}
