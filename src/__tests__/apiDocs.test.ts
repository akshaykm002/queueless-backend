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

  it("keeps the health endpoint public", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("QueueLess API is running");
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

  it("documents auth requests, responses, Origin, and cookie behavior", async () => {
    const response = await request(app).get("/api-docs.json");
    const { paths, components } = response.body;
    const authResultResponse = components.responses.AuthResult;
    const authResultSchema = components.schemas.AuthResultResponse;
    const authResultDataSchema = components.schemas.AuthResultData;
    const originParameter = { $ref: "#/components/parameters/AuthOrigin" };

    const register = paths["/api/v1/auth/register"].post;
    expect(register.security).toEqual([]);
    expect(register.parameters).toContainEqual(originParameter);
    expect(register.requestBody.required).toBe(true);
    expect(register.requestBody.content["application/json"].schema.$ref).toBe(
      "#/components/schemas/RegisterRequest"
    );
    expect(register.responses["201"].$ref).toBe(
      "#/components/responses/AuthResult"
    );
    expect(register.responses["400"]).toBeDefined();
    expect(register.responses["403"]).toBeDefined();
    expect(register.responses["409"]).toBeDefined();
    expect(register.responses["500"]).toBeDefined();

    const login = paths["/api/v1/auth/login"].post;
    expect(login.security).toEqual([]);
    expect(login.parameters).toContainEqual(originParameter);
    expect(login.requestBody.content["application/json"].schema.$ref).toBe(
      "#/components/schemas/LoginRequest"
    );
    expect(login.responses["401"]).toBeDefined();

    const refresh = paths["/api/v1/auth/refresh"].post;
    expect(refresh.security).toEqual([{ RefreshTokenCookie: [] }]);
    expect(refresh.parameters).toContainEqual(originParameter);
    expect(refresh.responses["401"]).toBeDefined();
    expect(refresh.responses["403"]).toBeDefined();
    expect(refresh.responses["409"]).toBeDefined();

    const logout = paths["/api/v1/auth/logout"].post;
    expect(logout.security).toEqual([{ RefreshTokenCookie: [] }]);
    expect(logout.parameters).toContainEqual(originParameter);
    expect(logout.responses["200"].$ref).toBe(
      "#/components/responses/LogoutSuccess"
    );

    const me = paths["/api/v1/auth/me"].get;
    expect(me.security).toEqual([{ BearerAuth: [] }]);
    expect(me.responses["200"].content["application/json"].schema.$ref).toBe(
      "#/components/schemas/MeResponse"
    );
    expect(me.responses["401"]).toBeDefined();

    expect(components.parameters.AuthOrigin).toMatchObject({
      name: "Origin",
      in: "header",
      required: true,
    });
    expect(components.securitySchemes.RefreshTokenCookie).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "refreshToken",
    });
    expect(authResultResponse.headers["Set-Cookie"].$ref).toBe(
      "#/components/headers/RefreshTokenCookie"
    );
    expect(components.responses.LogoutSuccess.headers["Set-Cookie"].$ref).toBe(
      "#/components/headers/ClearedRefreshTokenCookie"
    );
    expect(authResultSchema.required).toContain("data");
    expect(authResultDataSchema.required).toEqual([
      "accessToken",
      "user",
      "organization",
    ]);
    expect(authResultDataSchema.properties).not.toHaveProperty("refreshToken");

    expect(components.schemas.RegisterRequest.required).toEqual([
      "organizationName",
      "displayName",
      "email",
      "password",
    ]);
    expect(
      components.schemas.RegisterRequest.properties.password
    ).toMatchObject({
      format: "password",
      writeOnly: true,
      minLength: 12,
      maxLength: 128,
    });
    expect(components.schemas.LoginRequest.required).toEqual([
      "email",
      "password",
    ]);
    expect(components.headers.RefreshTokenCookie.description).toMatch(
      /HttpOnly.*refreshToken.*\/api\/v1\/auth/
    );
    expect(components.headers.RefreshTokenCookie.description).toContain(
      "Secure"
    );
  });
});
