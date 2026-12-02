import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../modules/auth/token.service.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../modules/auth/token.service.js")>();

  return {
    ...actual,
    createAccessToken: vi
      .fn()
      .mockRejectedValue(new Error("Simulated access-token signing failure")),
  };
});

import { createAccessToken } from "../modules/auth/token.service.js";
import { registerOwner } from "../modules/auth/auth.service.js";

describe("owner registration preflight", () => {
  const startSessionSpy = vi.spyOn(mongoose, "startSession");

  afterEach(() => {
    startSessionSpy.mockRestore();
  });

  it("fails token generation before starting a database session", async () => {
    await expect(
      registerOwner({
        organizationName: "North River Clinic",
        displayName: "Clinic Owner",
        email: "owner@example.com",
        password: "a-long-owner-password",
      })
    ).rejects.toThrow("Simulated access-token signing failure");

    expect(vi.mocked(createAccessToken)).toHaveBeenCalledOnce();
    expect(startSessionSpy).not.toHaveBeenCalled();
  });
});
