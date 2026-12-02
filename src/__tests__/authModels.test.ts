import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import AuthSession from "../modules/auth/models/AuthSession.js";
import User from "../modules/auth/models/User.js";
import Organization from "../modules/organizations/models/Organization.js";

describe("Organization model", () => {
  it("trims its name, normalizes its slug, and defaults to active", async () => {
    const organization = new Organization({
      name: "  North River Clinic  ",
      slug: "  North River Clinic!! ",
    });

    expect(organization.name).toBe("North River Clinic");
    expect(organization.slug).toBe("north-river-clinic");
    expect(organization.status).toBe("active");
    await organization.validate();
  });

  it("declares a unique index for the normalized slug", () => {
    const slugIndex = Organization.schema
      .indexes()
      .find(([fields]) => "slug" in fields);

    expect(slugIndex?.[1].unique).toBe(true);
  });
});

describe("User model", () => {
  it("normalizes email and defaults to an active user", async () => {
    const user = new User({
      organizationId: new Types.ObjectId(),
      displayName: "  Clinic Owner  ",
      email: "  Owner@Example.com ",
      passwordHash: "argon2-hash",
      role: "owner",
    });

    expect(user.displayName).toBe("Clinic Owner");
    expect(user.email).toBe("owner@example.com");
    expect(user.status).toBe("active");
    await user.validate();
  });

  it("declares unique email and tenant-role indexes", () => {
    const indexes = User.schema.indexes();
    const emailIndex = indexes.find(([fields]) => "email" in fields);
    const tenantRoleIndex = indexes.find(
      ([fields]) => "organizationId" in fields && "role" in fields
    );

    expect(emailIndex?.[1].unique).toBe(true);
    expect(tenantRoleIndex).toBeDefined();
  });

  it("limits roles and requires an organization and password hash", async () => {
    expect(User.schema.path("role").options.enum).toEqual([
      "owner",
      "admin",
      "staff",
    ]);

    const user = new User({
      displayName: "Clinic Staff",
      email: "staff@example.com",
      role: "staff",
    });

    await expect(user.validate()).rejects.toHaveProperty(
      "errors.organizationId"
    );
    await expect(user.validate()).rejects.toHaveProperty(
      "errors.passwordHash"
    );
  });
});

describe("AuthSession model", () => {
  it("requires tenant ownership and token lifecycle fields", async () => {
    const session = new AuthSession({
      sessionId: "session-1",
      userId: new Types.ObjectId(),
      organizationId: new Types.ObjectId(),
      currentRefreshTokenHash: "current-hash",
      expiresAt: new Date(Date.now() + 60_000),
    });

    await session.validate();
    expect(session.previousRefreshTokenHash).toBeUndefined();
  });

  it("declares session, tenant-user, and expiry TTL indexes", () => {
    const indexes = AuthSession.schema.indexes();
    const sessionIdIndex = indexes.find(([fields]) => "sessionId" in fields);
    const userOrganizationIndex = indexes.find(
      ([fields]) => "userId" in fields && "organizationId" in fields
    );
    const expiryIndex = indexes.find(([fields]) => "expiresAt" in fields);

    expect(sessionIdIndex?.[1].unique).toBe(true);
    expect(userOrganizationIndex).toBeDefined();
    expect(expiryIndex?.[1].expireAfterSeconds).toBe(0);
  });
});
