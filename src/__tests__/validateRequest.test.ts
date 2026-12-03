import express from "express";
import { describe, expect, it } from "vitest";
import request from "supertest";
import { z } from "zod";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  branchListQuerySchema,
  branchParamsSchema,
} from "../modules/branches/branch.schemas.js";
import { errorHandler } from "../shared/errors/errorHandler.js";

describe("validateRequest", () => {
  const app = express();
  app.use(express.json());

  app.post(
    "/body",
    validateRequest(z.object({ name: z.string().trim() }).strict()),
    (req, res) => res.json(req.body)
  );
  app.get(
    "/branches/:branchId",
    validateRequest(branchParamsSchema, "params"),
    (req, res) => res.json({ branchId: req.params.branchId })
  );
  app.get(
    "/branches",
    validateRequest(branchListQuerySchema, "query"),
    (req, res) => res.json({ includeInactive: req.query.includeInactive })
  );
  app.use(errorHandler);

  it("preserves body parsing and normalization by default", async () => {
    const response = await request(app)
      .post("/body")
      .send({ name: "  Main Clinic  " });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe("Main Clinic");
  });

  it("validates route params and query without changing body behavior", async () => {
    const validParams = await request(app).get(
      "/branches/64f000000000000000000001"
    );
    const invalidParams = await request(app).get("/branches/not-an-id");
    const validQuery = await request(app).get(
      "/branches?includeInactive=true"
    );
    const invalidQuery = await request(app).get("/branches?includeInactive=yes");

    expect(validParams.status).toBe(200);
    expect(invalidParams.status).toBe(400);
    expect(validQuery.status).toBe(200);
    expect(invalidQuery.status).toBe(400);
  });
});
