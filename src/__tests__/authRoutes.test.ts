import express from "express";
import { SignJWT } from "jose";
import mongoose, { Types } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { env } from "../config/env.js";
import AuthSession from "../modules/auth/models/AuthSession.js";
import User from "../modules/auth/models/User.js";
import Organization from "../modules/organizations/models/Organization.js";
import { createAccessToken } from "../modules/auth/token.service.js";
import { authorizeRole } from "../middleware/authorizeRole.js";
import type { AuthContext } from "../middleware/authenticate.js";
import { errorHandler } from "../shared/errors/errorHandler.js";
import app from "../app.js";

let replicaSet: MongoMemoryReplSet | undefined;

const origin = env.CORS_ORIGIN;

const registrationBody = {
  organizationName: "North River Clinic",
  displayName: "Clinic Owner",
  email: "owner@example.com",
  password: "a-long-owner-password",
};

const responseCookie = (response: {
  headers: Record<string, string | string[] | undefined>;
}): string => {
  const setCookie = response.headers["set-cookie"];
  return Array.isArray(setCookie) ? setCookie.join("; ") : setCookie ?? "";
};

const createExpiredAccessToken = async (): Promise<string> => {
  const now = Math.floor(Date.now() / 1_000);

  return new SignJWT({
    organizationId: "64f000000000000000000002",
    role: "owner",
    sid: "expired-session",
    tokenType: "access",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setSubject("64f000000000000000000001")
    .setJti("64f00000-0000-4000-8000-000000000001")
    .setIssuedAt(now - 60)
    .setExpirationTime(now - 1)
    .sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET));
};

beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await mongoose.connect(replicaSet.getUri());
  await Promise.all([Organization.init(), User.init(), AuthSession.init()]);
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await replicaSet?.stop();
}, 120_000);

beforeEach(async () => {
  await Promise.all([
    Organization.deleteMany({}),
    User.deleteMany({}),
    AuthSession.deleteMany({}),
  ]);
});

describe("authentication HTTP routes", () => {
  it("registers a clinic owner and sends refresh JWT only in an HttpOnly cookie", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send(registrationBody);
    const cookie = responseCookie(response);

    expect(response.status).toBe(201);
    expect(response.body.data.accessToken).toBeDefined();
    expect(response.body.data.user.role).toBe("owner");
    expect(response.body.data.organization.slug).toBe("north-river-clinic");
    expect(response.body.data).not.toHaveProperty("refreshToken");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/api/v1/auth");
    expect(cookie).not.toContain("Secure");
  });

  it("requires the exact configured Origin on every cookie-based auth route", async () => {
    const register = await request(app)
      .post("/api/v1/auth/register")
      .send(registrationBody);
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: registrationBody.email, password: registrationBody.password });
    const refresh = await request(app).post("/api/v1/auth/refresh");
    const logout = await request(app).post("/api/v1/auth/logout");
    const wrongOrigin = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", "https://attacker.example")
      .send(registrationBody);
    const nonCanonicalOrigin = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", `${new URL(origin).origin}/`)
      .send(registrationBody);

    expect(register.status).toBe(403);
    expect(login.status).toBe(403);
    expect(refresh.status).toBe(403);
    expect(logout.status).toBe(403);
    expect(wrongOrigin.status).toBe(403);
    expect(nonCanonicalOrigin.status).toBe(403);
    expect(await Organization.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });

  it("rejects malformed registration bodies with the centralized error shape", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ ...registrationBody, email: "invalid-email" });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: "Invalid request body",
    });
    expect(await Organization.countDocuments()).toBe(0);
  });

  it("logs in with a refresh cookie and generic invalid-credential errors", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send(registrationBody)
      .expect(201);

    const login = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", origin)
      .send({
        email: " OWNER@EXAMPLE.COM ",
        password: registrationBody.password,
      });
    const invalidLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", origin)
      .send({ email: "missing@example.com", password: "wrong-password" });

    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeDefined();
    expect(login.body.data).not.toHaveProperty("refreshToken");
    expect(responseCookie(login)).toContain("HttpOnly");
    expect(invalidLogin.status).toBe(401);
    expect(invalidLogin.body.message).toBe("Invalid email or password");
  });

  it("rotates the refresh cookie and clears it on logout", async () => {
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send(registrationBody)
      .expect(201);

    const refreshed = await agent
      .post("/api/v1/auth/refresh")
      .set("Origin", origin);

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeDefined();
    expect(refreshed.body.data).not.toHaveProperty("refreshToken");
    expect(responseCookie(refreshed)).toContain("HttpOnly");
    expect(responseCookie(refreshed)).toContain("SameSite=Lax");

    const loggedOut = await agent
      .post("/api/v1/auth/logout")
      .set("Origin", origin);
    const clearCookie = responseCookie(loggedOut);

    expect(loggedOut.status).toBe(200);
    expect(clearCookie).toContain("HttpOnly");
    expect(clearCookie).toContain("SameSite=Lax");
    expect(clearCookie).toContain("Path=/api/v1/auth");
    expect(clearCookie).toContain("Expires=Thu, 01 Jan 1970");

    const refreshAfterLogout = await agent
      .post("/api/v1/auth/refresh")
      .set("Origin", origin);
    expect(refreshAfterLogout.status).toBe(401);
  });

  it("protects /me and uses the active database tenant and role", async () => {
    const registration = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send(registrationBody);
    const accessToken = registration.body.data.accessToken as string;

    expect(
      (await request(app).get("/api/v1/auth/me")).status
    ).toBe(401);
    expect(
      (
        await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", "Bearer invalid")
      ).status
    ).toBe(401);
    const expiredAccessToken = await createExpiredAccessToken();
    expect(
      (
        await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", `Bearer ${expiredAccessToken}`)
      ).status
    ).toBe(401);

    await User.updateOne(
      { _id: new Types.ObjectId(registration.body.data.user.id) },
      { $set: { role: "staff" } }
    );

    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({
      id: registration.body.data.user.id,
      email: registrationBody.email,
      role: "staff",
    });
    expect(response.body.data.organization).toMatchObject({
      id: registration.body.data.organization.id,
      slug: "north-river-clinic",
    });

    await Organization.updateOne(
      { _id: new Types.ObjectId(registration.body.data.organization.id) },
      { $set: { status: "suspended" } }
    );
    expect(
      (
        await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", `Bearer ${accessToken}`)
      ).status
    ).toBe(401);

    await Organization.updateOne(
      { _id: new Types.ObjectId(registration.body.data.organization.id) },
      { $set: { status: "active" } }
    );
    await User.updateOne(
      { _id: new Types.ObjectId(registration.body.data.user.id) },
      { $set: { status: "disabled" } }
    );
    expect(
      (
        await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", `Bearer ${accessToken}`)
      ).status
    ).toBe(401);
  });

  it("rejects a token whose organization claim differs from the user's organization", async () => {
    const registration = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send(registrationBody);
    const otherOrganization = await Organization.create({
      name: "Other Clinic",
      slug: "other-clinic",
    });
    const token = await createAccessToken({
      userId: registration.body.data.user.id,
      organizationId: otherOrganization._id.toString(),
      role: "owner",
      sessionId: "test-session",
    });

    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
  });
});

describe("authorizeRole middleware", () => {
  const roleContext = (role: AuthContext["role"]): AuthContext => ({
    userId: "64f000000000000000000001",
    organizationId: "64f000000000000000000002",
    role,
    sessionId: "test-session",
    user: {
      id: "64f000000000000000000001",
      displayName: "Test User",
      email: "test@example.com",
    },
    organization: {
      id: "64f000000000000000000002",
      name: "Test Clinic",
      slug: "test-clinic",
    },
  });

  it("allows roles in the route allowlist and rejects other roles", async () => {
    const ownerOnlyApp = express();
    ownerOnlyApp.get(
      "/owner-only",
      (req, res, next) => {
        req.auth = roleContext("owner");
        next();
      },
      authorizeRole("owner"),
      (req, res) => res.status(204).end()
    );
    ownerOnlyApp.use(errorHandler);

    const staffOnlyApp = express();
    staffOnlyApp.get(
      "/admin-only",
      (req, res, next) => {
        req.auth = roleContext("staff");
        next();
      },
      authorizeRole("admin"),
      (req, res) => res.status(204).end()
    );
    staffOnlyApp.use(errorHandler);

    const ownerResponse = await request(ownerOnlyApp).get("/owner-only");
    const staffResponse = await request(staffOnlyApp).get("/admin-only");

    expect(ownerResponse.status).toBe(204);
    expect(staffResponse.status).toBe(403);
    expect(staffResponse.body.message).toBe("Insufficient permissions");
  });

  it("rejects authorization when authentication context is missing", async () => {
    const unauthenticatedApp = express();
    unauthenticatedApp.get(
      "/owner-only",
      authorizeRole("owner"),
      (req, res) => res.status(204).end()
    );
    unauthenticatedApp.use(errorHandler);

    const response = await request(unauthenticatedApp).get("/owner-only");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Authentication required");
  });
});
