import { describe, it, expect } from "vitest";
import request from "supertest";
import express from "express";
import { errorHandler } from "../shared/errors/errorHandler.js";
import { AppError } from "../shared/errors/AppError.js";

describe("Centralized error handler", () => {
  const app = express();
  app.use(express.json());

  app.get("/app-error", () => {
    throw new AppError("Custom error message", 400);
  });

  app.get("/generic-error", () => {
    throw new Error("Unexpected error");
  });

  app.use(errorHandler);

  it("should handle AppError with correct status code and message", async () => {
    const response = await request(app).get("/app-error");

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Custom error message");
  });

  it("should handle generic Error with 500 and generic message", async () => {
    const response = await request(app).get("/generic-error");

    expect(response.status).toBe(500);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Internal Server Error");
  });
});
