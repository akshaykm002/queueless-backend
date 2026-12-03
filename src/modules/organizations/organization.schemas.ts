import { z } from "zod";

export const organizationProfileUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();

export type OrganizationProfileUpdateInput = z.infer<
  typeof organizationProfileUpdateSchema
>;
