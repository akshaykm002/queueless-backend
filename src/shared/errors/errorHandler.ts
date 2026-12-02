
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "./AppError.js";
import logger from "../../config/logger.js";
import { env } from "../../config/env.js";

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const productionMessage = (statusCode: number): string => {
  switch (statusCode) {
    case 400:
      return "Invalid request";
    case 401:
      return "Unauthorized";
    case 403:
      return "Forbidden";
    case 404:
      return "Not Found";
    case 409:
      return "Conflict";
    default:
      return statusCode >= 500 ? "Internal Server Error" : "Request failed";
  }
};

export const errorHandler: ErrorRequestHandler = (
  err,
  req,
  res,
  next
) => {
  let statusCode = 500;
  let message = "Internal Server Error";

  if (err instanceof ZodError) {
    statusCode = 400;
    message = "Invalid request";
  } else if (isDuplicateKeyError(err)) {
    statusCode = 409;
    message = "Conflict";
  } else if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  }

  logger.error(
    { message: err.message, path: req.originalUrl, method: req.method },
    "Error"
  );

  res.status(statusCode).json({
    success: false,
    message:
      env.NODE_ENV === "production"
        ? productionMessage(statusCode)
        : message,
  });
};
