import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform((email) => email.toLowerCase());

const displayNameSchema = z.string().trim().min(1).max(120);

export const registerSchema = z
  .object({
    organizationName: z.string().trim().min(1).max(120),
    displayName: displayNameSchema,
    email: emailSchema,
    password: z.string().min(12).max(128),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
