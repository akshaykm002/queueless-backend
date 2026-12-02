import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "../modules/auth/auth.schemas.js";

describe("Authentication request schemas", () => {
  it("normalizes owner registration input without changing the password", () => {
    const result = registerSchema.safeParse({
      organizationName: "  North River Clinic ",
      displayName: " Clinic Owner ",
      email: " Owner@Example.com ",
      password: "  long-enough-password  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        organizationName: "North River Clinic",
        displayName: "Clinic Owner",
        email: "owner@example.com",
        password: "  long-enough-password  ",
      });
    }
  });

  it("rejects short registration passwords and client-supplied roles", () => {
    const shortPassword = registerSchema.safeParse({
      organizationName: "North River Clinic",
      displayName: "Clinic Owner",
      email: "owner@example.com",
      password: "short",
    });
    const suppliedRole = registerSchema.safeParse({
      organizationName: "North River Clinic",
      displayName: "Clinic Owner",
      email: "owner@example.com",
      password: "long-enough-password",
      role: "owner",
    });

    expect(shortPassword.success).toBe(false);
    expect(suppliedRole.success).toBe(false);
  });

  it("allows non-empty legacy-length login passwords and normalizes email", () => {
    const result = loginSchema.safeParse({
      email: " Staff@Example.com ",
      password: "short",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        email: "staff@example.com",
        password: "short",
      });
    }
  });

  it("rejects invalid email addresses and empty login passwords", () => {
    expect(
      loginSchema.safeParse({
        email: "not-an-email",
        password: "password",
      }).success
    ).toBe(false);
    expect(
      loginSchema.safeParse({
        email: "staff@example.com",
        password: "",
      }).success
    ).toBe(false);
  });
});
