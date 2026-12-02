import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../shared/errors/AppError.js";

export const validateRequest = (schema: ZodType): RequestHandler => (
  req,
  res,
  next
) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    next(new AppError("Invalid request body", 400));
    return;
  }

  req.body = result.data;
  next();
};
