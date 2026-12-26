import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  collectionLinks,
  collections,
  links,
  namespaces,
  shareLinks,
} from "@/db/schema";
import { requireAuth } from "@/lib/permissions";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const shareRows = await db
    .select()
    .from(shareLinks)
    .where(eq(shareLinks.token, token))
    .limit(1);

  const share = shareRows[0];
  if (!share) {
    return Response.json({ error: "Share link not found." }, { status: 404 });
  }

  if (share.linkId) {
    const rows = await db
      .select({
        id: links.id,
        alias: links.alias,
        title: links.title,
        destinationUrl: links.destinationUrl,
        description: links.description,
        tags: links.tags,
        namespaceName: namespaces.name,
        namespaceSlug: namespaces.slug,
      })
      .from(links)
      .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
      .where(eq(links.id, share.linkId))
      .limit(1);

    if (!rows[0]) {
      return Response.json({ error: "Shared link no longer exists." }, { status: 404 });
    }

    return Response.json(
      { type: "link", token: share.token, link: rows[0] },
      { status: 200 }
    );
  }

  if (share.collectionId) {
    const colRows = await db
      .select({
        id: collections.id,
        name: collections.name,
        description: collections.description,
      })
      .from(collections)
      .where(eq(collections.id, share.collectionId))
      .limit(1);

    if (!colRows[0]) {
      return Response.json(
        { error: "Shared collection no longer exists." },
        { status: 404 }
      );
    }

    const items = await db
      .select({
        id: links.id,
        alias: links.alias,
        title: links.title,
        destinationUrl: links.destinationUrl,
        description: links.description,
        tags: links.tags,
        namespaceName: namespaces.name,
        namespaceSlug: namespaces.slug,
      })
      .from(collectionLinks)
      .innerJoin(links, eq(collectionLinks.linkId, links.id))
      .innerJoin(namespaces, eq(links.namespaceId, namespaces.id))
      .where(eq(collectionLinks.collectionId, share.collectionId))
      .orderBy(asc(collectionLinks.createdAt));

    return Response.json(
      {
        type: "collection",
        token: share.token,
        collection: colRows[0],
        links: items,
      },
      { status: 200 }
    );
  }

  return Response.json({ error: "Share link not found." }, { status: 404 });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { token } = await params;

  const shareRows = await db
    .select({ id: shareLinks.id, createdById: shareLinks.createdById })
    .from(shareLinks)
    .where(eq(shareLinks.token, token))
    .limit(1);

  const share = shareRows[0];
  if (!share) {
    return Response.json({ error: "Share link not found." }, { status: 404 });
  }
  if (share.createdById !== user.id) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  await db.delete(shareLinks).where(eq(shareLinks.id, share.id));
  return Response.json({ ok: true }, { status: 200 });
}
