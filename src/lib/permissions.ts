import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { namespaceMembers } from "@/db/schema";
import { type AuthUser, getCurrentUser } from "@/lib/auth";

export type NamespaceRole = "owner" | "editor" | "viewer";

const uuidSchema = z.string().uuid();

export async function requireAuth(): Promise<
  | { user: AuthUser; errorResponse: null }
  | { user: null; errorResponse: Response }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      errorResponse: Response.json({ error: "Unauthorized." }, { status: 401 }),
    };
  }
  return { user, errorResponse: null };
}

export async function requireNamespaceRole(
  userId: string,
  namespaceId: string,
  allowedRoles: NamespaceRole[]
): Promise<
  | { membership: { id: string; role: NamespaceRole }; errorResponse: null }
  | { membership: null; errorResponse: Response }
> {
  if (!uuidSchema.safeParse(namespaceId).success) {
    return {
      membership: null,
      errorResponse: Response.json(
        { error: "Invalid namespace ID." },
        { status: 400 }
      ),
    };
  }

  const rows = await db
    .select({
      id: namespaceMembers.id,
      role: namespaceMembers.role,
    })
    .from(namespaceMembers)
    .where(
      and(
        eq(namespaceMembers.namespaceId, namespaceId),
        eq(namespaceMembers.userId, userId)
      )
    )
    .limit(1);

  const membership = rows[0];

  if (!membership || !allowedRoles.includes(membership.role)) {
    return {
      membership: null,
      errorResponse: Response.json({ error: "Forbidden." }, { status: 403 }),
    };
  }

  return { membership, errorResponse: null };
}
