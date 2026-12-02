import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { env } from "../config/env.js";
import {
  createAccessToken,
  createRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../modules/auth/token.service.js";

const identity = {
  userId: "64f000000000000000000001",
  organizationId: "64f000000000000000000002",
  role: "staff" as const,
  sessionId: "auth-session-1",
};

const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const refreshSecret = new TextEncoder().encode(env.JWT_REFRESH_SECRET);

const createSignedToken = async ({
  issuer = env.JWT_ISSUER,
  audience = env.JWT_AUDIENCE,
  expiration = Math.floor(Date.now() / 1000) + 60,
  tokenType = "access",
  secret = accessSecret,
  algorithm = "HS256",
}: {
  issuer?: string;
  audience?: string;
  expiration?: number;
  tokenType?: string;
  secret?: Uint8Array;
  algorithm?: "HS256" | "HS384";
} = {}): Promise<string> =>
  new SignJWT({
    organizationId: identity.organizationId,
    role: identity.role,
    sid: identity.sessionId,
    tokenType,
  })
    .setProtectedHeader({ alg: algorithm, typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(identity.userId)
    .setJti("64f00000-0000-4000-8000-000000000001")
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(secret);

describe("token service", () => {
  it("creates and verifies access and refresh tokens with required claims", async () => {
    const accessToken = await createAccessToken(identity);
    const refreshToken = await createRefreshToken(identity);
    const accessClaims = await verifyAccessToken(accessToken);
    const refreshClaims = await verifyRefreshToken(refreshToken);

    expect(accessClaims).toMatchObject({
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
      sub: identity.userId,
      organizationId: identity.organizationId,
      role: identity.role,
      sid: identity.sessionId,
      tokenType: "access",
    });
    expect(accessClaims.jti).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
    );
    expect(accessClaims.exp).toBeGreaterThan(accessClaims.iat);
    expect(refreshClaims).toMatchObject({
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
      sub: identity.userId,
      organizationId: identity.organizationId,
      role: identity.role,
      sid: identity.sessionId,
      tokenType: "refresh",
    });
    expect(refreshClaims.jti).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
    );
    expect(refreshClaims.exp).toBeGreaterThan(refreshClaims.iat);
  });

  it("rejects malformed, wrong-secret, wrong-algorithm, and mismatched tokens", async () => {
    const refreshToken = await createRefreshToken(identity);
    const wrongSecret = await createSignedToken({
      secret: new TextEncoder().encode("not-the-configured-access-secret"),
    });
    const wrongAlgorithm = await createSignedToken({ algorithm: "HS384" });
    const wrongIssuer = await createSignedToken({ issuer: "other-api" });
    const wrongAudience = await createSignedToken({
      audience: "other-client",
    });
    const accessToken = await createAccessToken(identity);

    await expect(verifyAccessToken("not-a-jwt")).rejects.toThrow();
    await expect(verifyAccessToken(refreshToken)).rejects.toThrow();
    await expect(verifyAccessToken(wrongSecret)).rejects.toThrow();
    await expect(verifyAccessToken(wrongAlgorithm)).rejects.toThrow();
    await expect(verifyAccessToken(wrongIssuer)).rejects.toThrow();
    await expect(verifyAccessToken(wrongAudience)).rejects.toThrow();
    await expect(verifyRefreshToken(accessToken)).rejects.toThrow();
  });

  it("rejects expired access and refresh tokens and a wrong type claim", async () => {
    const expiredAccessToken = await createSignedToken({
      expiration: Math.floor(Date.now() / 1000) - 1,
    });
    const expiredRefreshToken = await createSignedToken({
      expiration: Math.floor(Date.now() / 1000) - 1,
      tokenType: "refresh",
      secret: refreshSecret,
    });
    const wrongTypeToken = await createSignedToken({
      tokenType: "refresh",
    });

    await expect(verifyAccessToken(expiredAccessToken)).rejects.toThrow();
    await expect(verifyRefreshToken(expiredRefreshToken)).rejects.toThrow();
    await expect(verifyAccessToken(wrongTypeToken)).rejects.toThrow();
  });

  it("rejects invalid identity claims before signing", async () => {
    await expect(
      createAccessToken({ ...identity, organizationId: "not-an-object-id" })
    ).rejects.toThrow();
  });
});
