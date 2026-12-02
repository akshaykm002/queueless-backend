
import type { ErrorRequestHandler } from "express";
import { AppError } from "./AppError.js";
import logger from "../../config/logger.js";

export const errorHandler: ErrorRequestHandler = (
  err,
  req,
  res,
  next
) => {
  let statusCode = 500;
  let message = "Internal Server Error";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  }

  logger.error(
    { message: err.message, path: req.originalUrl, method: req.method },
    "Error"
  );

  res.status(statusCode).json({
    success: false,
    message,
  });
};
