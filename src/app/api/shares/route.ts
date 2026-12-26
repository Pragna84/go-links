import { randomBytes } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { collections, links, shareLinks } from "@/db/schema";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";

const createShareSchema = z
  .object({
    linkId: z.string().uuid("Invalid link ID").optional(),
    collectionId: z.string().uuid("Invalid collection ID").optional(),
  })
  .refine(
    (data) => Boolean(data.linkId) !== Boolean(data.collectionId),
    "Provide either linkId or collectionId (not both)"
  );

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const rows = await db
    .select({
      id: shareLinks.id,
      token: shareLinks.token,
      linkId: shareLinks.linkId,
      collectionId: shareLinks.collectionId,
      createdAt: shareLinks.createdAt,
    })
    .from(shareLinks)
    .where(eq(shareLinks.createdById, user.id))
    .orderBy(desc(shareLinks.createdAt));

  return Response.json({ shares: rows }, { status: 200 });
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

  const parsed = createShareSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid share input." },
      { status: 400 }
    );
  }

  if (parsed.data.linkId) {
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
  } else if (parsed.data.collectionId) {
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
  }

  const token = randomBytes(16).toString("hex");

  const [created] = await db
    .insert(shareLinks)
    .values({
      token,
      createdById: user.id,
      linkId: parsed.data.linkId ?? null,
      collectionId: parsed.data.collectionId ?? null,
    })
    .returning();

  return Response.json(
    {
      share: created,
      shareUrlPath: `/api/shares/${created.token}`,
    },
    { status: 201 }
  );
}
