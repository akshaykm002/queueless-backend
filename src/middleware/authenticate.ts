import type { RequestHandler } from "express";
import { errors as joseErrors } from "jose";
import { ZodError } from "zod";
import { AppError } from "../shared/errors/AppError.js";
import { verifyAccessToken } from "../modules/auth/token.service.js";
import { userRoles } from "../modules/auth/models/User.js";
import User from "../modules/auth/models/User.js";
import Organization from "../modules/organizations/models/Organization.js";

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: (typeof userRoles)[number];
  sessionId: string;
  user: {
    id: string;
    displayName: string;
    email: string;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
  };
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

const invalidAccessToken = () =>
  new AppError("Invalid or expired access token", 401);

export const authenticate: RequestHandler = async (req, res, next) => {
  const authorization = req.get("authorization");
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (!token) {
    next(new AppError("Authentication required", 401));
    return;
  }

  try {
    const claims = await verifyAccessToken(token);
    const [user, organization] = await Promise.all([
      User.findById(claims.sub),
      Organization.findById(claims.organizationId),
    ]);

    if (
      !user ||
      user.status !== "active" ||
      user.organizationId.toString() !== claims.organizationId ||
      !organization ||
      organization.status !== "active"
    ) {
      next(invalidAccessToken());
      return;
    }

    req.auth = {
      userId: user._id.toString(),
      organizationId: user.organizationId.toString(),
      role: user.role,
      sessionId: claims.sid,
      user: {
        id: user._id.toString(),
        displayName: user.displayName,
        email: user.email,
      },
      organization: {
        id: organization._id.toString(),
        name: organization.name,
        slug: organization.slug,
      },
    };

    next();
  } catch (error) {
    if (error instanceof joseErrors.JOSEError || error instanceof ZodError) {
      next(invalidAccessToken());
      return;
    }

    next(error);
  }
};
