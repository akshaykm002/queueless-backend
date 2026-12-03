import { z } from "zod";

const branchNameSchema = z.string().trim().min(1).max(120);

const optionalAddressText = (max: number) =>
  z.string().trim().min(1).max(max).optional();

const branchAddressSchema = z
  .object({
    line1: optionalAddressText(200),
    line2: optionalAddressText(200),
    city: optionalAddressText(120),
    region: optionalAddressText(120),
    postalCode: optionalAddressText(32),
    country: optionalAddressText(100),
  })
  .strict();

const branchContactSchema = z
  .object({
    phone: optionalAddressText(32),
    email: z.string().trim().max(254).email().transform((email) => email.toLowerCase()).optional(),
  })
  .strict();

export const organizationProfileUpdateSchema = z
  .object({
    name: branchNameSchema,
  })
  .strict();

export const branchCreateSchema = z
  .object({
    name: branchNameSchema,
    address: branchAddressSchema.optional(),
    contact: branchContactSchema.optional(),
  })
  .strict();

export const branchUpdateSchema = z
  .object({
    name: branchNameSchema.optional(),
    address: branchAddressSchema.optional(),
    contact: branchContactSchema.optional(),
  })
  .strict()
  .refine(
    (input) =>
      input.name !== undefined ||
      input.address !== undefined ||
      input.contact !== undefined,
    { message: "At least one branch field must be provided" }
  );

export const branchParamsSchema = z
  .object({
    branchId: z.string().regex(/^[\da-f]{24}$/i),
  })
  .strict();

export const branchListQuerySchema = z
  .object({
    includeInactive: z.enum(["true", "false"]).optional(),
  })
  .strict();

export type OrganizationProfileUpdateInput = z.infer<
  typeof organizationProfileUpdateSchema
>;
export type BranchCreateInput = z.infer<typeof branchCreateSchema>;
export type BranchUpdateInput = z.infer<typeof branchUpdateSchema>;
export type BranchParams = z.infer<typeof branchParamsSchema>;
export type BranchListQuery = z.infer<typeof branchListQuerySchema>;
