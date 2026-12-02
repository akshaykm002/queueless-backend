import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "../shared/errors/AppError.js";

const isCanonicalOrigin = (value: string): boolean => {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
};

const allowedOrigin = isCanonicalOrigin(env.CORS_ORIGIN)
  ? env.CORS_ORIGIN
  : undefined;

export const verifyAuthOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get("origin");

  if (
    !origin ||
    origin === "null" ||
    !allowedOrigin ||
    !isCanonicalOrigin(origin) ||
    origin !== allowedOrigin
  ) {
    next(new AppError("Invalid request origin", 403));
    return;
  }

  next();
};
