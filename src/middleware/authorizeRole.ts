import type { RequestHandler } from "express";
import { userRoles } from "../modules/auth/models/User.js";
import { AppError } from "../shared/errors/AppError.js";

type UserRole = (typeof userRoles)[number];

export const authorizeRole = (...allowedRoles: UserRole[]): RequestHandler => (
  req,
  res,
  next
) => {
  if (!req.auth) {
    next(new AppError("Authentication required", 401));
    return;
  }

  if (!allowedRoles.includes(req.auth.role)) {
    next(new AppError("Insufficient permissions", 403));
    return;
  }

  next();
};
