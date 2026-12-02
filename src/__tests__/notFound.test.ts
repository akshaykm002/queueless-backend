import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app.js";

describe("404 route handling", () => {
  it("should return 404 for undefined routes", async () => {
    const response = await request(app).get("/api/v1/nonexistent-route");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain("not found");
  });
});
