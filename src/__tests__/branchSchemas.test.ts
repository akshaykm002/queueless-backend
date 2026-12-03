import { describe, expect, it } from "vitest";
import {
  branchCreateSchema,
  branchListQuerySchema,
  branchParamsSchema,
  branchUpdateSchema,
  organizationProfileUpdateSchema,
} from "../modules/branches/branch.schemas.js";

describe("Organization and branch request schemas", () => {
  it("allows only a trimmed organization name for profile updates", () => {
    expect(
      organizationProfileUpdateSchema.safeParse({ name: "  North Clinic " })
    ).toMatchObject({
      success: true,
      data: { name: "North Clinic" },
    });
    expect(
      organizationProfileUpdateSchema.safeParse({
        name: "North Clinic",
        slug: "north-clinic",
      }).success
    ).toBe(false);
    expect(
      organizationProfileUpdateSchema.safeParse({
        name: "North Clinic",
        status: "suspended",
      }).success
    ).toBe(false);
  });

  it("validates branch creation and normalizes contact email", () => {
    const parsed = branchCreateSchema.safeParse({
      name: "  Downtown ",
      address: { city: " Toronto " },
      contact: { email: "  INFO@EXAMPLE.COM " },
    });

    expect(parsed).toMatchObject({
      success: true,
      data: {
        name: "Downtown",
        address: { city: "Toronto" },
        contact: { email: "info@example.com" },
      },
    });
  });

  it("rejects client-supplied tenant and status fields", () => {
    const organizationId = "64f000000000000000000001";

    expect(
      branchCreateSchema.safeParse({
        name: "Downtown",
        organizationId,
      }).success
    ).toBe(false);
    expect(
      branchCreateSchema.safeParse({
        name: "Downtown",
        status: "inactive",
      }).success
    ).toBe(false);
    expect(
      branchUpdateSchema.safeParse({ status: "active" }).success
    ).toBe(false);
    expect(
      branchUpdateSchema.safeParse({ organizationId }).success
    ).toBe(false);
  });

  it("requires at least one editable field for branch updates", () => {
    expect(branchUpdateSchema.safeParse({}).success).toBe(false);
    expect(branchUpdateSchema.safeParse({ name: "Uptown" }).success).toBe(
      true
    );
  });

  it("validates branch ObjectId params and the includeInactive query", () => {
    expect(
      branchParamsSchema.safeParse({
        branchId: "64f000000000000000000001",
      }).success
    ).toBe(true);
    expect(
      branchParamsSchema.safeParse({ branchId: "not-an-object-id" }).success
    ).toBe(false);
    expect(branchListQuerySchema.safeParse({ includeInactive: "true" }).success)
      .toBe(true);
    expect(branchListQuerySchema.safeParse({ includeInactive: "false" }).success)
      .toBe(true);
    expect(branchListQuerySchema.safeParse({ includeInactive: "yes" }).success)
      .toBe(false);
    expect(branchListQuerySchema.safeParse({ organizationId: "tenant-id" }).success)
      .toBe(false);
  });
});
