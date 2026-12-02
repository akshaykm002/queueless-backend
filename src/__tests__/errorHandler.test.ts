import { describe, it, expect } from "vitest";
import request from "supertest";
import express from "express";
import { errorHandler } from "../shared/errors/errorHandler.js";
import { AppError } from "../shared/errors/AppError.js";
import { env } from "../config/env.js";
import { z } from "zod";

describe("Centralized error handler", () => {
  const app = express();
  app.use(express.json());

  app.get("/app-error", () => {
    throw new AppError("Custom error message", 400);
  });

  app.get("/generic-error", () => {
    throw new Error("Unexpected error");
  });

  app.get("/zod-error", () => {
    const result = z.string().safeParse(42);

    if (!result.success) {
      throw result.error;
    }
  });

  app.get("/duplicate-key", () => {
    throw Object.assign(new Error("E11000 duplicate key index details"), {
      code: 11000,
    });
  });

  app.get("/invalid-credentials", () => {
    throw new AppError("Invalid email or password", 401);
  });

  app.get("/invalid-token", () => {
    throw new AppError("Invalid or expired access token", 401);
  });

  app.get("/forbidden-role", () => {
    throw new AppError("Insufficient permissions", 403);
  });

  app.get("/invalid-origin", () => {
    throw new AppError("Invalid request origin", 403);
  });

  app.get("/refresh-conflict", () => {
    throw new AppError(
      "Refresh token was already rotated; retry with the latest token",
      409
    );
  });

  app.get("/sensitive-app-error", () => {
    throw new AppError(
      "password=sentinel jwt=sentinel hash=sentinel secret=sentinel",
      401
    );
  });

  app.get("/sensitive-internal-error", () => {
    throw new Error(
      "MongoServerError stack trace with database internals and secrets"
    );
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

  it("maps Zod errors to a safe 400 response", async () => {
    const response = await request(app).get("/zod-error");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: "Invalid request",
    });
  });

  it.each([
    ["/invalid-credentials", 401, "Invalid email or password"],
    ["/invalid-token", 401, "Invalid or expired access token"],
    ["/forbidden-role", 403, "Insufficient permissions"],
    ["/invalid-origin", 403, "Invalid request origin"],
    [
      "/refresh-conflict",
      409,
      "Refresh token was already rotated; retry with the latest token",
    ],
  ])("preserves authentication error mapping for %s", async (path, status, message) => {
    const response = await request(app).get(path);

    expect(response.status).toBe(status);
    expect(response.body).toEqual({ success: false, message });
  });

  it("maps duplicate database keys to a safe 409 response", async () => {
    const response = await request(app).get("/duplicate-key");

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ success: false, message: "Conflict" });
    expect(response.text).not.toContain("E11000");
    expect(response.text).not.toContain("index details");
  });

  it("does not expose application or internal error details in production", async () => {
    const originalNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "production";

    try {
      const appErrorResponse = await request(app).get("/sensitive-app-error");
      const internalErrorResponse = await request(app).get(
        "/sensitive-internal-error"
      );

      expect(appErrorResponse.status).toBe(401);
      expect(appErrorResponse.body).toEqual({
        success: false,
        message: "Unauthorized",
      });
      expect(internalErrorResponse.status).toBe(500);
      expect(internalErrorResponse.body).toEqual({
        success: false,
        message: "Internal Server Error",
      });

      const responseBodies = `${appErrorResponse.text} ${internalErrorResponse.text}`;
      expect(responseBodies).not.toMatch(
        /password|jwt|hash|secret|stack trace|MongoServerError|database internals/i
      );
    } finally {
      env.NODE_ENV = originalNodeEnv;
    }
  });
});
