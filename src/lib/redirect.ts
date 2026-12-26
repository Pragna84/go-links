import { and, asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { links, namespaceMembers, namespaces } from "@/db/schema";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";
import { httpUrlSchema } from "@/lib/validation";

export const ACTIVE_NAMESPACE_COOKIE = "go_links_namespace";

export async function resolveGoRedirect(
  rawAlias: string,
  explicitNamespaceSlug?: string
): Promise<Response> {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const alias = decodeURIComponent(rawAlias).trim().toLowerCase();
  if (!alias) {
    return Response.json({ error: "Alias is required." }, { status: 400 });
  }

  let targetNamespaceId: string | null = null;

  if (explicitNamespaceSlug) {
    const slug = decodeURIComponent(explicitNamespaceSlug).trim().toLowerCase();
    const nsRows = await db
      .select({ id: namespaces.id })
      .from(namespaces)
      .where(eq(namespaces.slug, slug))
      .limit(1);

    const ns = nsRows[0];
    if (!ns) {
      return Response.json({ error: "Namespace not found." }, { status: 404 });
    }

    const { errorResponse: roleError } = await requireNamespaceRole(
      user.id,
      ns.id,
      ["owner", "editor", "viewer"]
    );
    if (roleError) return roleError;

    targetNamespaceId = ns.id;
  } else {
    const cookieStore = await cookies();
    const selectedSlug = cookieStore.get(ACTIVE_NAMESPACE_COOKIE)?.value;

    const userNamespaces = await db
      .select({
        id: namespaces.id,
        slug: namespaces.slug,
      })
      .from(namespaceMembers)
      .innerJoin(namespaces, eq(namespaceMembers.namespaceId, namespaces.id))
      .where(eq(namespaceMembers.userId, user.id))
      .orderBy(asc(namespaces.createdAt));

    if (selectedSlug) {
      const matched = userNamespaces.find((ns) => ns.slug === selectedSlug);
      if (matched) targetNamespaceId = matched.id;
    }

    if (!targetNamespaceId) {
      const personal = userNamespaces.find((ns) =>
        ns.slug.startsWith("personal-")
      );
      targetNamespaceId = (personal ?? userNamespaces[0])?.id ?? null;
    }
  }

  if (!targetNamespaceId) {
    return Response.json(
      { error: "No accessible namespace found." },
      { status: 404 }
    );
  }

  const linkRows = await db
    .select({
      destinationUrl: links.destinationUrl,
    })
    .from(links)
    .where(
      and(eq(links.namespaceId, targetNamespaceId), eq(links.alias, alias))
    )
    .limit(1);

  const link = linkRows[0];
  if (!link) {
    return Response.json(
      { error: `Alias "${alias}" not found in this namespace.` },
      { status: 404 }
    );
  }

  if (!httpUrlSchema.safeParse(link.destinationUrl).success) {
    return Response.json(
      { error: "Unsafe destination URL." },
      { status: 400 }
    );
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: link.destinationUrl,
      "Cache-Control": "no-store",
    },
  });
}
