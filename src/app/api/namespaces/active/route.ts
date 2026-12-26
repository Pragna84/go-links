import { asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { namespaceMembers, namespaces } from "@/db/schema";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";
import { ACTIVE_NAMESPACE_COOKIE } from "@/lib/redirect";

const setActiveNamespaceSchema = z.object({
  namespaceId: z.string().uuid("Invalid namespace ID"),
});

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const cookieStore = await cookies();
  const selectedSlug = cookieStore.get(ACTIVE_NAMESPACE_COOKIE)?.value;

  const rows = await db
    .select({
      id: namespaces.id,
      name: namespaces.name,
      slug: namespaces.slug,
      role: namespaceMembers.role,
    })
    .from(namespaceMembers)
    .innerJoin(namespaces, eq(namespaceMembers.namespaceId, namespaces.id))
    .where(eq(namespaceMembers.userId, user.id))
    .orderBy(asc(namespaces.createdAt));

  const active =
    (selectedSlug && rows.find((r) => r.slug === selectedSlug)) ||
    rows.find((r) => r.slug.startsWith("personal-")) ||
    rows[0] ||
    null;

  return Response.json({ activeNamespace: active }, { status: 200 });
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

  const parsed = setActiveNamespaceSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid namespace ID." },
      { status: 400 }
    );
  }

  const { membership, errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    parsed.data.namespaceId,
    ["owner", "editor", "viewer"]
  );
  if (roleError) return roleError;

  const nsRows = await db
    .select({
      id: namespaces.id,
      name: namespaces.name,
      slug: namespaces.slug,
    })
    .from(namespaces)
    .where(eq(namespaces.id, parsed.data.namespaceId))
    .limit(1);

  const ns = nsRows[0];
  if (!ns) {
    return Response.json({ error: "Namespace not found." }, { status: 404 });
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_NAMESPACE_COOKIE, ns.slug, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });

  return Response.json(
    { activeNamespace: { ...ns, role: membership.role } },
    { status: 200 }
  );
}
