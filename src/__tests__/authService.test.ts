import mongoose, { Types } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { AppError } from "../shared/errors/AppError.js";
import { hashRefreshToken } from "../modules/auth/refreshTokenHash.js";
import { verifyAccessToken, verifyRefreshToken } from "../modules/auth/token.service.js";
import AuthSession from "../modules/auth/models/AuthSession.js";
import User from "../modules/auth/models/User.js";
import Organization from "../modules/organizations/models/Organization.js";
import { createRefreshToken } from "../modules/auth/token.service.js";
import {
  login,
  logout,
  registerOwner,
  rotateRefreshToken,
} from "../modules/auth/auth.service.js";
import type { RegisterInput } from "../modules/auth/auth.schemas.js";

let replicaSet: MongoMemoryReplSet;

const registrationInput = (
  overrides: Partial<RegisterInput> = {}
): RegisterInput => ({
  organizationName: "North River Clinic",
  displayName: "Clinic Owner",
  email: "owner@example.com",
  password: "a-long-owner-password",
  ...overrides,
});

beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await mongoose.connect(replicaSet.getUri());
  await Promise.all([Organization.init(), User.init(), AuthSession.init()]);
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await replicaSet.stop();
}, 120_000);

beforeEach(async () => {
  await Promise.all([
    Organization.deleteMany({}),
    User.deleteMany({}),
    AuthSession.deleteMany({}),
  ]);
});

describe("authentication service", () => {
  it("creates an owner, organization, and hashed refresh session atomically", async () => {
    const result = await registerOwner(registrationInput());
    const refreshClaims = await verifyRefreshToken(result.refreshToken);
    const storedSession = await AuthSession.findOne({
      sessionId: refreshClaims.sid,
    }).select("+currentRefreshTokenHash");
    const storedUser = await User.findOne({ email: "owner@example.com" }).select(
      "+passwordHash"
    );

    expect(await Organization.countDocuments()).toBe(1);
    expect(await User.countDocuments()).toBe(1);
    expect(await AuthSession.countDocuments()).toBe(1);
    expect(result.user.role).toBe("owner");
    expect(result.organization.slug).toBe("north-river-clinic");
    expect(storedUser?.passwordHash).not.toBe(registrationInput().password);
    expect(storedSession?.currentRefreshTokenHash).toBe(
      hashRefreshToken(result.refreshToken)
    );
    expect(storedSession?.currentRefreshTokenHash).not.toBe(result.refreshToken);
    await expect(verifyAccessToken(result.accessToken)).resolves.toMatchObject({
      sub: result.user.id,
      organizationId: result.organization.id,
      role: "owner",
    });
  });

  it("rolls back organization and session creation when owner email conflicts", async () => {
    await registerOwner(registrationInput());

    await expect(
      registerOwner(
        registrationInput({
          organizationName: "Second Clinic",
          email: "owner@example.com",
        })
      )
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "A clinic or account with these details already exists",
    });

    expect(await Organization.countDocuments()).toBe(1);
    expect(await User.countDocuments()).toBe(1);
    expect(await AuthSession.countDocuments()).toBe(1);
  });

  it("logs in with normalized email and uses generic invalid-credential errors", async () => {
    await registerOwner(registrationInput());

    const result = await login({
      email: " OWNER@EXAMPLE.COM ",
      password: registrationInput().password,
    });
    expect(result.user.email).toBe("owner@example.com");
    await expect(
      login({ email: "missing@example.com", password: "wrong-password" })
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid email or password",
    });
    await expect(
      login({ email: "owner@example.com", password: "wrong-password" })
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid email or password",
    });
  });

  it("rotates refresh tokens and preserves only their hashes", async () => {
    const initial = await registerOwner(registrationInput());
    const initialClaims = await verifyRefreshToken(initial.refreshToken);
    const rotated = await rotateRefreshToken(initial.refreshToken);
    const rotatedClaims = await verifyRefreshToken(rotated.refreshToken);
    const storedSession = await AuthSession.findOne({
      sessionId: initialClaims.sid,
    }).select("+currentRefreshTokenHash +previousRefreshTokenHash");

    expect(rotatedClaims.jti).not.toBe(initialClaims.jti);
    expect(storedSession?.currentRefreshTokenHash).toBe(
      hashRefreshToken(rotated.refreshToken)
    );
    expect(storedSession?.previousRefreshTokenHash).toBe(
      hashRefreshToken(initial.refreshToken)
    );
    expect(storedSession?.currentRefreshTokenHash).not.toContain(
      rotated.refreshToken
    );
    await expect(verifyAccessToken(rotated.accessToken)).resolves.toMatchObject({
      sub: initial.user.id,
      organizationId: initial.organization.id,
    });
  });

  it("does not revoke a session for a concurrent refresh inside the grace window", async () => {
    const initial = await registerOwner(registrationInput());
    const refreshResults = await Promise.allSettled([
      rotateRefreshToken(initial.refreshToken),
      rotateRefreshToken(initial.refreshToken),
    ]);
    const fulfilled = refreshResults.filter(
      (result) => result.status === "fulfilled"
    );
    const rejected = refreshResults.filter(
      (result) => result.status === "rejected"
    );
    const storedSession = await AuthSession.findOne({
      sessionId: (await verifyRefreshToken(initial.refreshToken)).sid,
    }).select("+currentRefreshTokenHash");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0]?.status === "rejected") {
      expect(rejected[0].reason).toBeInstanceOf(AppError);
      expect(rejected[0].reason.statusCode).toBe(409);
    }
    if (fulfilled[0]?.status === "fulfilled") {
      expect(storedSession?.currentRefreshTokenHash).toBe(
        hashRefreshToken(fulfilled[0].value.refreshToken)
      );
    }
    expect(storedSession?.revokedAt).toBeUndefined();
  });

  it("revokes a session when a rotated token is reused outside the grace window", async () => {
    const initial = await registerOwner(registrationInput());
    const claims = await verifyRefreshToken(initial.refreshToken);
    await rotateRefreshToken(initial.refreshToken);
    await AuthSession.updateOne(
      { sessionId: claims.sid },
      { $set: { lastRotatedAt: new Date(Date.now() - 6_000) } }
    );

    await expect(rotateRefreshToken(initial.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid or expired refresh token",
    });

    const storedSession = await AuthSession.findOne({
      sessionId: claims.sid,
    });
    expect(storedSession?.revokedAt).toBeInstanceOf(Date);
    expect(storedSession?.revokeReason).toBe("refresh_token_reuse");
  });

  it("rechecks user and organization status before refreshing", async () => {
    const initial = await registerOwner(registrationInput());
    await User.updateOne(
      { _id: new Types.ObjectId(initial.user.id) },
      { $set: { status: "disabled" } }
    );

    await expect(rotateRefreshToken(initial.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });

    const claims = await verifyRefreshToken(initial.refreshToken);
    const storedSession = await AuthSession.findOne({
      sessionId: claims.sid,
    });
    expect(storedSession?.revokeReason).toBe("user_inactive");
  });

  it("revokes the refresh session when the organization is suspended", async () => {
    const initial = await registerOwner(registrationInput());
    await Organization.updateOne(
      { _id: new Types.ObjectId(initial.organization.id) },
      { $set: { status: "suspended" } }
    );

    await expect(rotateRefreshToken(initial.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });

    const claims = await verifyRefreshToken(initial.refreshToken);
    const storedSession = await AuthSession.findOne({
      sessionId: claims.sid,
    });
    expect(storedSession?.revokeReason).toBe("organization_inactive");
  });

  it("does not allow a refresh token to use another tenant's session", async () => {
    const first = await registerOwner(registrationInput());
    const second = await registerOwner(
      registrationInput({
        organizationName: "South Clinic",
        email: "second-owner@example.com",
      })
    );
    const secondClaims = await verifyRefreshToken(second.refreshToken);
    const mismatchedRefreshToken = await createRefreshToken({
      userId: first.user.id,
      organizationId: first.organization.id,
      role: "owner",
      sessionId: secondClaims.sid,
    });

    await expect(
      rotateRefreshToken(mismatchedRefreshToken)
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid or expired refresh token",
    });

    const secondSession = await AuthSession.findOne({
      sessionId: secondClaims.sid,
    }).select("+currentRefreshTokenHash");
    expect(secondSession?.currentRefreshTokenHash).toBe(
      hashRefreshToken(second.refreshToken)
    );
    expect(secondSession?.revokedAt).toBeUndefined();
  });

  it("revokes the current refresh session on logout", async () => {
    const initial = await registerOwner(registrationInput());
    const claims = await verifyRefreshToken(initial.refreshToken);

    await expect(logout(initial.refreshToken)).resolves.toBeUndefined();

    const storedSession = await AuthSession.findOne({
      sessionId: claims.sid,
    });
    expect(storedSession?.revokedAt).toBeInstanceOf(Date);
    expect(storedSession?.revokeReason).toBe("logout");
  });
});
