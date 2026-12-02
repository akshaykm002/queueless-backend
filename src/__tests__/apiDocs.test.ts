import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";

describe("API documentation", () => {
  it("serves Swagger UI at /api-docs", async () => {
    const response = await request(app).get("/api-docs").redirects(1);

    expect(response.status).toBe(200);
    expect(response.type).toBe("text/html");
    expect(response.text).toContain("swagger-ui");
  });

  it("serves the OpenAPI specification with the health response and JWT scheme", async () => {
    const response = await request(app).get("/api-docs.json");

    expect(response.status).toBe(200);
    expect(response.body.openapi).toBe("3.1.0");

    const healthOperation =
      response.body.paths["/api/v1/health"].get;
    expect(healthOperation.security).toEqual([]);
    expect(
      healthOperation.responses["200"].content["application/json"].schema.$ref
    ).toBe("#/components/schemas/HealthResponse");

    const healthSchema = response.body.components.schemas.HealthResponse;
    expect(healthSchema.required).toEqual([
      "success",
      "message",
      "timestamp",
      "uptime",
    ]);
    expect(healthSchema.properties.message.const).toBe(
      "QueueLess API is running"
    );
    expect(healthSchema.properties.timestamp.format).toBe("date-time");
    expect(healthSchema.properties.uptime.type).toBe("number");

    expect(response.body.security).toEqual([{ BearerAuth: [] }]);
    expect(response.body.components.securitySchemes.BearerAuth).toMatchObject({
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    });
    expect(response.body.components.responses).toHaveProperty("BadRequest");
    expect(response.body.components.responses).toHaveProperty("Unauthorized");
    expect(response.body.components.responses).toHaveProperty("NotFound");
    expect(response.body.components.responses).toHaveProperty(
      "InternalServerError"
    );
  });
});
