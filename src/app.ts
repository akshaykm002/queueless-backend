
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { errorHandler } from "./shared/errors/errorHandler.js";
import { AppError } from "./shared/errors/AppError.js";
import { env } from "./config/env.js";

const app = express();

// Security middleware
app.use(helmet());

// Cross-Origin Resource Sharing
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  })
);

// Request body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "QueueLess API is running",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});


// Handle undefined routes
app.use((req, res, next) => {
  next(
    new AppError(
      `Route ${req.originalUrl} not found`,
      404
    )
  );
});

// Centralized error handling
app.use(errorHandler);


export default app;
