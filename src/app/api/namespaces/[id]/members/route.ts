import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { namespaceMembers, users } from "@/db/schema";
import { requireAuth, requireNamespaceRole } from "@/lib/permissions";

const inviteMemberSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address"),
  role: z.enum(["viewer", "editor"]),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { id: namespaceId } = await params;

  const { errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    namespaceId,
    ["owner", "editor", "viewer"]
  );
  if (roleError) return roleError;

  const members = await db
    .select({
      id: namespaceMembers.id,
      userId: users.id,
      email: users.email,
      name: users.name,
      role: namespaceMembers.role,
      createdAt: namespaceMembers.createdAt,
    })
    .from(namespaceMembers)
    .innerJoin(users, eq(namespaceMembers.userId, users.id))
    .where(eq(namespaceMembers.namespaceId, namespaceId))
    .orderBy(asc(namespaceMembers.createdAt));

  return Response.json({ members }, { status: 200 });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const { id: namespaceId } = await params;

  const { errorResponse: roleError } = await requireNamespaceRole(
    user.id,
    namespaceId,
    ["owner"]
  );
  if (roleError) return roleError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = inviteMemberSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid invite input.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const targetEmail = parsed.data.email.toLowerCase();

  const targetUsers = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
    })
    .from(users)
    .where(eq(users.email, targetEmail))
    .limit(1);

  const targetUser = targetUsers[0];
  if (!targetUser) {
    return Response.json(
      { error: "No registered user found with that email." },
      { status: 404 }
    );
  }

  const existingMember = await db
    .select({ id: namespaceMembers.id })
    .from(namespaceMembers)
    .where(
      and(
        eq(namespaceMembers.namespaceId, namespaceId),
        eq(namespaceMembers.userId, targetUser.id)
      )
    )
    .limit(1);

  if (existingMember.length > 0) {
    return Response.json(
      { error: "That user is already a member of this namespace." },
      { status: 409 }
    );
  }

  const [created] = await db
    .insert(namespaceMembers)
    .values({
      namespaceId,
      userId: targetUser.id,
      role: parsed.data.role,
    })
    .returning({
      id: namespaceMembers.id,
      role: namespaceMembers.role,
      createdAt: namespaceMembers.createdAt,
    });

  return Response.json(
    {
      member: {
        id: created.id,
        userId: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
        role: created.role,
        createdAt: created.createdAt,
      },
    },
    { status: 201 }
  );
}
