import { randomUUID } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { errors as joseErrors } from "jose";
import { ZodError } from "zod";
import { AppError } from "../../shared/errors/AppError.js";
import AuthSession from "./models/AuthSession.js";
import User, { userRoles } from "./models/User.js";
import Organization from "../organizations/models/Organization.js";
import { hashPassword, verifyPassword } from "./password.service.js";
import { hashRefreshToken } from "./refreshTokenHash.js";
import {
  createAccessToken,
  createRefreshToken,
  verifyRefreshToken,
  type TokenIdentity,
} from "./token.service.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const invalidCredentials = () =>
  new AppError("Invalid email or password", 401);
const invalidRefreshToken = () =>
  new AppError("Invalid or expired refresh token", 401);
const refreshConflict = () =>
  new AppError("Refresh token was already rotated; retry with the latest token", 409);

const refreshConcurrencyGraceMs = 5_000;

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const verifyRefreshClaims = async (refreshToken: string) => {
  try {
    return await verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error instanceof joseErrors.JOSEError || error instanceof ZodError) {
      throw invalidRefreshToken();
    }

    throw error;
  }
};

const isWithinConcurrencyGrace = (
  session: {
    previousRefreshTokenHash?: string | null;
    lastRotatedAt?: Date | null;
  },
  presentedTokenHash: string,
  now: Date
): boolean => {
  if (
    session.previousRefreshTokenHash !== presentedTokenHash ||
    !session.lastRotatedAt
  ) {
    return false;
  }

  const elapsedMs = now.getTime() - session.lastRotatedAt.getTime();
  return elapsedMs >= 0 && elapsedMs <= refreshConcurrencyGraceMs;
};

const revokeSession = async (
  sessionId: Types.ObjectId,
  reason: string,
  now = new Date()
): Promise<void> => {
  await AuthSession.updateOne(
    { _id: sessionId, revokedAt: null },
    {
      $set: {
        revokedAt: now,
        revokeReason: reason,
        lastUsedAt: now,
      },
    }
  );
};

interface AuthServiceResult {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    organizationId: string;
    displayName: string;
    email: string;
    role: (typeof userRoles)[number];
  };
  organization: {
    id: string;
    name: string;
    slug: string;
  };
}

const createResult = (
  user: {
    _id: Types.ObjectId;
    organizationId: Types.ObjectId;
    displayName: string;
    email: string;
    role: (typeof userRoles)[number];
  },
  organization: {
    _id: Types.ObjectId;
    name: string;
    slug: string;
  },
  accessToken: string,
  refreshToken: string
): AuthServiceResult => ({
  accessToken,
  refreshToken,
  user: {
    id: user._id.toString(),
    organizationId: user.organizationId.toString(),
    displayName: user.displayName,
    email: user.email,
    role: user.role,
  },
  organization: {
    id: organization._id.toString(),
    name: organization.name,
    slug: organization.slug,
  },
});

const prepareTokens = async (
  identity: TokenIdentity
): Promise<{
  accessToken: string;
  refreshToken: string;
  refreshTokenHash: string;
  refreshExpiresAt: Date;
}> => {
  const [accessToken, refreshToken] = await Promise.all([
    createAccessToken(identity),
    createRefreshToken(identity),
  ]);
  const refreshClaims = await verifyRefreshToken(refreshToken);

  return {
    accessToken,
    refreshToken,
    refreshTokenHash: hashRefreshToken(refreshToken),
    refreshExpiresAt: new Date(refreshClaims.exp * 1_000),
  };
};

export const registerOwner = async (
  input: RegisterInput
): Promise<AuthServiceResult> => {
  const organizationId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const sessionId = randomUUID();
  const passwordHash = await hashPassword(input.password);
  const identity: TokenIdentity = {
    userId: userId.toString(),
    organizationId: organizationId.toString(),
    role: "owner",
    sessionId,
  };
  const tokens = await prepareTokens(identity);

  const databaseSession = await mongoose.startSession();
  let result: AuthServiceResult | undefined;

  try {
    await databaseSession.withTransaction(async () => {
      const organization = new Organization({
        _id: organizationId,
        name: input.organizationName,
        slug: input.organizationName,
      });
      await organization.save({ session: databaseSession });

      const user = new User({
        _id: userId,
        organizationId,
        displayName: input.displayName,
        email: input.email.trim().toLowerCase(),
        passwordHash,
        role: "owner",
        status: "active",
      });
      await user.save({ session: databaseSession });

      const authSession = new AuthSession({
        sessionId,
        userId,
        organizationId,
        currentRefreshTokenHash: tokens.refreshTokenHash,
        expiresAt: tokens.refreshExpiresAt,
        lastUsedAt: new Date(),
      });
      await authSession.save({ session: databaseSession });

      result = createResult(
        user,
        organization,
        tokens.accessToken,
        tokens.refreshToken
      );
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "A clinic or account with these details already exists",
        409
      );
    }

    throw error;
  } finally {
    await databaseSession.endSession();
  }

  if (!result) {
    throw new Error("Owner registration transaction completed without a result");
  }

  return result;
};

export const login = async (input: LoginInput): Promise<AuthServiceResult> => {
  const user = await User.findOne({
    email: input.email.trim().toLowerCase(),
  }).select("+passwordHash");

  if (!user || user.status !== "active") {
    throw invalidCredentials();
  }

  const passwordMatches = await verifyPassword(user.passwordHash, input.password);
  if (!passwordMatches) {
    throw invalidCredentials();
  }

  const organization = await Organization.findById(user.organizationId);
  if (!organization || organization.status !== "active") {
    throw invalidCredentials();
  }

  const sessionId = randomUUID();
  const identity: TokenIdentity = {
    userId: user._id.toString(),
    organizationId: organization._id.toString(),
    role: user.role,
    sessionId,
  };
  const tokens = await prepareTokens(identity);

  await AuthSession.create({
    sessionId,
    userId: user._id,
    organizationId: organization._id,
    currentRefreshTokenHash: tokens.refreshTokenHash,
    expiresAt: tokens.refreshExpiresAt,
    lastUsedAt: new Date(),
  });

  return createResult(
    user,
    organization,
    tokens.accessToken,
    tokens.refreshToken
  );
};

export const rotateRefreshToken = async (
  refreshToken: string
): Promise<AuthServiceResult> => {
  const claims = await verifyRefreshClaims(refreshToken);
  const presentedTokenHash = hashRefreshToken(refreshToken);
  const now = new Date();
  const session = await AuthSession.findOne({
    sessionId: claims.sid,
    userId: claims.sub,
    organizationId: claims.organizationId,
  }).select("+currentRefreshTokenHash +previousRefreshTokenHash");

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt.getTime() <= now.getTime()
  ) {
    throw invalidRefreshToken();
  }

  if (session.currentRefreshTokenHash !== presentedTokenHash) {
    if (isWithinConcurrencyGrace(session, presentedTokenHash, now)) {
      throw refreshConflict();
    }

    await revokeSession(session._id, "refresh_token_reuse", now);
    throw invalidRefreshToken();
  }

  const [user, organization] = await Promise.all([
    User.findOne({
      _id: claims.sub,
      organizationId: claims.organizationId,
    }),
    Organization.findById(claims.organizationId),
  ]);

  if (!user || user.status !== "active") {
    await revokeSession(session._id, "user_inactive", now);
    throw invalidRefreshToken();
  }

  if (!organization || organization.status !== "active") {
    await revokeSession(session._id, "organization_inactive", now);
    throw invalidRefreshToken();
  }

  const identity: TokenIdentity = {
    userId: user._id.toString(),
    organizationId: organization._id.toString(),
    role: user.role,
    sessionId: session.sessionId,
  };
  const tokens = await prepareTokens(identity);
  const updatedSession = await AuthSession.findOneAndUpdate(
    {
      _id: session._id,
      currentRefreshTokenHash: presentedTokenHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        currentRefreshTokenHash: tokens.refreshTokenHash,
        previousRefreshTokenHash: presentedTokenHash,
        lastRotatedAt: now,
        lastUsedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!updatedSession) {
    const latestSession = await AuthSession.findById(session._id).select(
      "+currentRefreshTokenHash +previousRefreshTokenHash"
    );

    if (
      !latestSession ||
      latestSession.revokedAt ||
      latestSession.expiresAt.getTime() <= Date.now()
    ) {
      throw invalidRefreshToken();
    }

    if (
      latestSession.currentRefreshTokenHash !== presentedTokenHash &&
      isWithinConcurrencyGrace(
        latestSession,
        presentedTokenHash,
        new Date()
      )
    ) {
      throw refreshConflict();
    }

    if (latestSession.currentRefreshTokenHash !== presentedTokenHash) {
      await revokeSession(latestSession._id, "refresh_token_reuse");
      throw invalidRefreshToken();
    }

    throw invalidRefreshToken();
  }

  return createResult(
    user,
    organization,
    tokens.accessToken,
    tokens.refreshToken
  );
};

export const logout = async (refreshToken: string): Promise<void> => {
  const claims = await verifyRefreshClaims(refreshToken);
  const now = new Date();

  await AuthSession.updateOne(
    {
      sessionId: claims.sid,
      userId: claims.sub,
      organizationId: claims.organizationId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: now,
        revokeReason: "logout",
        lastUsedAt: now,
      },
    }
  );
};
