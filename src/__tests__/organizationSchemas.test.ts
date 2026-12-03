import { describe, expect, it } from "vitest";
import { organizationProfileUpdateSchema } from "../modules/organizations/organization.schemas.js";

describe("Organization profile update schema", () => {
  it("trims and validates a non-empty name within the model limit", () => {
    expect(
      organizationProfileUpdateSchema.safeParse({ name: "  North Clinic " })
    ).toMatchObject({
      success: true,
      data: { name: "North Clinic" },
    });
    expect(
      organizationProfileUpdateSchema.safeParse({ name: ` ${"a".repeat(120)} ` })
        .success
    ).toBe(true);
    expect(
      organizationProfileUpdateSchema.safeParse({ name: "   " }).success
    ).toBe(false);
    expect(
      organizationProfileUpdateSchema.safeParse({
        name: "a".repeat(121),
      }).success
    ).toBe(false);
  });

  it.each(["slug", "status", "organizationId"])(
    "rejects client-supplied %s",
    (field) => {
      expect(
        organizationProfileUpdateSchema.safeParse({
          name: "North Clinic",
          [field]: "untrusted",
        }).success
      ).toBe(false);
    }
  );
});
