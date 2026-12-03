import mongoose from "mongoose";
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
import app from "../app.js";
import { env } from "../config/env.js";
import AuthSession from "../modules/auth/models/AuthSession.js";
import User from "../modules/auth/models/User.js";
import Organization from "../modules/organizations/models/Organization.js";

let replicaSet: MongoMemoryReplSet | undefined;

const registrationBody = (name: string, email: string) => ({
  organizationName: name,
  displayName: `${name} Owner`,
  email,
  password: "a-long-owner-password",
});

const registerOwner = async (name: string, email: string) => {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .set("Origin", env.CORS_ORIGIN)
    .send(registrationBody(name, email));

  expect(response.status).toBe(201);
  return {
    accessToken: response.body.data.accessToken as string,
    organization: response.body.data.organization as {
      id: string;
      name: string;
      slug: string;
    },
    user: response.body.data.user as { id: string },
  };
};

const profileRequest = (accessToken: string) =>
  request(app)
    .get("/api/v1/organizations/me")
    .set("Authorization", `Bearer ${accessToken}`);

const updateRequest = (
  accessToken: string,
  body: Record<string, unknown>
) =>
  request(app)
    .patch("/api/v1/organizations/me")
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);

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

describe("organization profile routes", () => {
  it.each(["owner", "admin", "staff"] as const)(
    "allows %s to read the safe profile for their organization",
    async (role) => {
      const owner = await registerOwner(
        "North River Clinic",
        `${role}@example.com`
      );
      if (role !== "owner") {
        await User.updateOne(
          { _id: owner.user.id },
          { $set: { role } }
        );
      }

      const response = await profileRequest(owner.accessToken);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        data: {
          id: owner.organization.id,
          name: owner.organization.name,
          slug: owner.organization.slug,
          status: "active",
        },
      });
      expect(Object.keys(response.body.data).sort()).toEqual(
        ["createdAt", "id", "name", "slug", "status", "updatedAt"].sort()
      );
      expect(response.body.data.createdAt).toEqual(expect.any(String));
      expect(response.body.data.updatedAt).toEqual(expect.any(String));
    }
  );

  it("allows owners to update only the organization name", async () => {
    const owner = await registerOwner("North River Clinic", "owner@example.com");
    const original = await Organization.findById(owner.organization.id).lean();

    const response = await updateRequest(owner.accessToken, {
      name: "  North River Health  ",
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: owner.organization.id,
      name: "North River Health",
      slug: owner.organization.slug,
      status: "active",
    });
    expect(response.body.data.updatedAt).not.toBe(
      original?.updatedAt.toISOString()
    );

    const storedOrganization = await Organization.findById(
      owner.organization.id
    ).lean();
    expect(storedOrganization?.name).toBe("North River Health");
    expect(storedOrganization?.slug).toBe(owner.organization.slug);
    expect(storedOrganization?.status).toBe("active");
  });

  it.each(["admin", "staff"] as const)(
    "forbids %s from updating the organization profile",
    async (role) => {
      const owner = await registerOwner(
        "North River Clinic",
        `${role}@example.com`
      );
      await User.updateOne(
        { _id: owner.user.id },
        { $set: { role } }
      );

      const response = await updateRequest(owner.accessToken, {
        name: "Attempted Change",
      });

      expect(response.status).toBe(403);
      expect(await Organization.findById(owner.organization.id).lean()).toMatchObject({
        name: "North River Clinic",
        slug: owner.organization.slug,
      });
    }
  );

  it("rejects invalid and extra update fields", async () => {
    const owner = await registerOwner("North River Clinic", "owner@example.com");

    const emptyName = await updateRequest(owner.accessToken, { name: "  " });
    const extraSlug = await updateRequest(owner.accessToken, {
      name: "Changed",
      slug: "changed-slug",
    });
    const extraTenantId = await updateRequest(owner.accessToken, {
      name: "Changed",
      organizationId: "64f000000000000000000099",
    });

    expect(emptyName.status).toBe(400);
    expect(extraSlug.status).toBe(400);
    expect(extraTenantId.status).toBe(400);
    expect(await Organization.findById(owner.organization.id).lean()).toMatchObject({
      name: "North River Clinic",
      slug: owner.organization.slug,
    });
  });

  it("derives the profile tenant from the access token and isolates two organizations", async () => {
    const first = await registerOwner(
      "North River Clinic",
      "first-owner@example.com"
    );
    const second = await registerOwner(
      "South Lake Clinic",
      "second-owner@example.com"
    );

    const firstProfile = await profileRequest(first.accessToken);
    const secondProfile = await profileRequest(second.accessToken);
    const legitimateUpdate = await updateRequest(first.accessToken, {
      name: "Renamed North Clinic",
    });
    const attemptedCrossTenantUpdate = await updateRequest(
      first.accessToken,
      {
        name: "Attempted Cross-Tenant Change",
        organizationId: second.organization.id,
      }
    );

    expect(firstProfile.body.data.id).toBe(first.organization.id);
    expect(secondProfile.body.data.id).toBe(second.organization.id);
    expect(legitimateUpdate.status).toBe(200);
    expect(legitimateUpdate.body.data).toMatchObject({
      id: first.organization.id,
      name: "Renamed North Clinic",
      slug: first.organization.slug,
      status: "active",
    });
    expect(attemptedCrossTenantUpdate.status).toBe(400);

    const [storedFirst, storedSecond] = await Promise.all([
      Organization.findById(first.organization.id).lean(),
      Organization.findById(second.organization.id).lean(),
    ]);
    expect(storedFirst?.name).toBe("Renamed North Clinic");
    expect(storedSecond?.name).toBe("South Lake Clinic");
  });

  it("requires authentication and reports a missing organization as not found", async () => {
    const unauthenticated = await request(app).get(
      "/api/v1/organizations/me"
    );
    expect(unauthenticated.status).toBe(401);

    const missingOrganizationId = new mongoose.Types.ObjectId().toString();
    const { getOrganizationProfile } = await import(
      "../modules/organizations/organization.service.js"
    );
    await expect(
      getOrganizationProfile(missingOrganizationId)
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Organization not found",
    });
  });
});
