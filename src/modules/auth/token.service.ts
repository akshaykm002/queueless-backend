import { randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { env } from "../../config/env.js";
import { userRoles } from "./models/User.js";

const signingAlgorithm = "HS256";
const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const refreshSecret = new TextEncoder().encode(env.JWT_REFRESH_SECRET);

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);

const tokenIdentitySchema = z.object({
  userId: objectIdSchema,
  organizationId: objectIdSchema,
  role: z.enum(userRoles),
  sessionId: z.string().min(1),
});

export type TokenIdentity = z.infer<typeof tokenIdentitySchema>;

const commonClaimsSchema = z.object({
  iss: z.literal(env.JWT_ISSUER),
  aud: z.union([
    z.literal(env.JWT_AUDIENCE),
    z.array(z.literal(env.JWT_AUDIENCE)).min(1),
  ]),
  sub: objectIdSchema,
  organizationId: objectIdSchema,
  role: z.enum(userRoles),
  sid: z.string().min(1),
  jti: z.string().uuid(),
  iat: z.number().int(),
  exp: z.number().int(),
});

const accessClaimsSchema = commonClaimsSchema.extend({
  tokenType: z.literal("access"),
});

const refreshClaimsSchema = commonClaimsSchema.extend({
  tokenType: z.literal("refresh"),
});

export type AccessTokenClaims = z.infer<typeof accessClaimsSchema>;
export type RefreshTokenClaims = z.infer<typeof refreshClaimsSchema>;

const requiredClaims = [
  "iss",
  "aud",
  "sub",
  "exp",
  "iat",
  "jti",
  "sid",
  "organizationId",
  "role",
  "tokenType",
];

const createToken = async (
  identityInput: TokenIdentity,
  tokenType: "access" | "refresh"
): Promise<string> => {
  const identity = tokenIdentitySchema.parse(identityInput);
  const isAccessToken = tokenType === "access";

  return new SignJWT({
    organizationId: identity.organizationId,
    role: identity.role,
    sid: identity.sessionId,
    tokenType,
  })
    .setProtectedHeader({ alg: signingAlgorithm, typ: "JWT" })
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setSubject(identity.userId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(
      isAccessToken ? env.JWT_ACCESS_TTL : env.JWT_REFRESH_TTL
    )
    .sign(isAccessToken ? accessSecret : refreshSecret);
};

const verifyToken = async (token: string, secret: Uint8Array) =>
  jwtVerify(token, secret, {
    algorithms: [signingAlgorithm],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    requiredClaims,
  });

export const createAccessToken = (
  identity: TokenIdentity
): Promise<string> => createToken(identity, "access");

export const createRefreshToken = (
  identity: TokenIdentity
): Promise<string> => createToken(identity, "refresh");

export const verifyAccessToken = async (
  token: string
): Promise<AccessTokenClaims> => {
  const { payload } = await verifyToken(token, accessSecret);
  return accessClaimsSchema.parse(payload);
};

export const verifyRefreshToken = async (
  token: string
): Promise<RefreshTokenClaims> => {
  const { payload } = await verifyToken(token, refreshSecret);
  return refreshClaimsSchema.parse(payload);
};
