import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../shared/errors/AppError.js";

type RequestPart = "body" | "params" | "query";

export const validateRequest = (
  schema: ZodType,
  part: RequestPart = "body"
): RequestHandler => (req, res, next) => {
  const value =
    part === "body" ? req.body : part === "params" ? req.params : req.query;
  const result = schema.safeParse(value);

  if (!result.success) {
    next(
      new AppError(
        `Invalid request ${part === "body" ? "body" : part}`,
        400
      )
    );
    return;
  }

  if (part === "body") {
    req.body = result.data;
  }
  next();
};
