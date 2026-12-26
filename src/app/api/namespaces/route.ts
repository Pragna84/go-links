import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { namespaceMembers, namespaces } from "@/db/schema";
import { requireAuth } from "@/lib/permissions";

const createNamespaceSchema = z.object({
  name: z.string().trim().min(1, "Namespace name is required").max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must use lowercase letters, numbers, and hyphens only"
    )
    .min(2, "Slug must be at least 2 characters")
    .max(40),
});

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  const rows = await db
    .select({
      id: namespaces.id,
      name: namespaces.name,
      slug: namespaces.slug,
      ownerId: namespaces.ownerId,
      role: namespaceMembers.role,
      createdAt: namespaces.createdAt,
    })
    .from(namespaceMembers)
    .innerJoin(namespaces, eq(namespaceMembers.namespaceId, namespaces.id))
    .where(eq(namespaceMembers.userId, user.id))
    .orderBy(asc(namespaces.createdAt));

  return Response.json({ namespaces: rows }, { status: 200 });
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

  const parsed = createNamespaceSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid namespace input.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const existing = await db
    .select({ id: namespaces.id })
    .from(namespaces)
    .where(eq(namespaces.slug, parsed.data.slug))
    .limit(1);

  if (existing.length > 0) {
    return Response.json(
      { error: "That namespace slug is already taken." },
      { status: 409 }
    );
  }

  const namespaceId = randomUUID();

  try {
    const [created] = await db.batch([
      db
        .insert(namespaces)
        .values({
          id: namespaceId,
          name: parsed.data.name,
          slug: parsed.data.slug,
          ownerId: user.id,
        })
        .returning({
          id: namespaces.id,
          name: namespaces.name,
          slug: namespaces.slug,
          ownerId: namespaces.ownerId,
          createdAt: namespaces.createdAt,
        }),
      db.insert(namespaceMembers).values({
        namespaceId,
        userId: user.id,
        role: "owner",
      }),
    ]);

    return Response.json(
      {
        namespace: {
          ...created[0],
          role: "owner",
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const pgCode =
      typeof error === "object" && error !== null
        ? ((error as { code?: string; cause?: { code?: string } }).code ??
          (error as { cause?: { code?: string } }).cause?.code)
        : undefined;

    if (pgCode === "23505") {
      return Response.json(
        { error: "That namespace slug is already taken." },
        { status: 409 }
      );
    }

    console.error("Create namespace failed:", error);
    return Response.json(
      { error: "Could not create namespace." },
      { status: 500 }
    );
  }
}
