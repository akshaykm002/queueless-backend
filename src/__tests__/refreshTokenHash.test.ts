import { describe, expect, it } from "vitest";
import { hashRefreshToken } from "../modules/auth/refreshTokenHash.js";

describe("refresh token hashing", () => {
  it("returns a deterministic SHA-256 hex digest", () => {
    const refreshToken = "test-refresh-token";
    const firstHash = hashRefreshToken(refreshToken);

    expect(firstHash).toBe(hashRefreshToken(refreshToken));
    expect(firstHash).toMatch(/^[\da-f]{64}$/);
    expect(firstHash).not.toBe(refreshToken);
  });

  it("produces different hashes for different tokens", () => {
    expect(hashRefreshToken("refresh-token-one")).not.toBe(
      hashRefreshToken("refresh-token-two")
    );
  });
});
