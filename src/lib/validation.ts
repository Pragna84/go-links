import { z } from "zod";

export const httpUrlSchema = z
  .string()
  .trim()
  .url("Please enter a valid URL")
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Destination URL must start with http:// or https://" }
  );

export const aliasSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9_-]*$/,
    "Alias must start with a letter or number and use only letters, numbers, '-' or '_'"
  )
  .min(1, "Alias is required")
  .max(64, "Alias must be 64 characters or less");

const tagsSchema = z
  .array(z.string().trim().min(1).max(32))
  .max(20)
  .transform((items) => [...new Set(items.map((t) => t.toLowerCase()))]);

export const createLinkSchema = z.object({
  namespaceId: z.string().uuid("Invalid namespace ID"),
  alias: aliasSchema,
  title: z.string().trim().min(1, "Title is required").max(120),
  destinationUrl: httpUrlSchema,
  description: z.string().trim().max(500).optional().default(""),
  tags: tagsSchema.optional().default([]),
});

export const updateLinkSchema = z
  .object({
    alias: aliasSchema.optional(),
    title: z.string().trim().min(1, "Title cannot be empty").max(120).optional(),
    destinationUrl: httpUrlSchema.optional(),
    description: z.string().trim().max(500).optional(),
    tags: tagsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });
