import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { namespaceMembers, namespaces, users } from "@/db/schema";
import { hashPassword } from "@/lib/password";

const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Please provide a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid sign-up input.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();

  const existingUser = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUser.length > 0) {
    return Response.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const userId = randomUUID();
  const namespaceId = randomUUID();
  const personalSlug = `personal-${userId.slice(0, 8)}`;

  try {
    const [createdUsers, createdNamespaces] = await db.batch([
      db
        .insert(users)
        .values({
          id: userId,
          email,
          name: parsed.data.name,
          passwordHash,
        })
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          createdAt: users.createdAt,
        }),
      db
        .insert(namespaces)
        .values({
          id: namespaceId,
          name: "Personal",
          slug: personalSlug,
          ownerId: userId,
        })
        .returning({
          id: namespaces.id,
          name: namespaces.name,
          slug: namespaces.slug,
        }),
      db.insert(namespaceMembers).values({
        namespaceId,
        userId,
        role: "owner",
      }),
    ]);

    return Response.json(
      {
        user: createdUsers[0],
        personalNamespace: createdNamespaces[0],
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
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    console.error("Signup failed:", error);
    return Response.json(
      { error: "Could not create account. Please try again." },
      { status: 500 }
    );
  }
}
