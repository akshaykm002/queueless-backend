import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../modules/auth/password.service.js";

describe("password service", () => {
  it("hashes passwords with Argon2id and verifies the original password", async () => {
    const password = "a-long-test-password";
    const passwordHash = await hashPassword(password);

    expect(passwordHash).not.toBe(password);
    expect(passwordHash.startsWith("$argon2id$")).toBe(true);
    await expect(verifyPassword(passwordHash, password)).resolves.toBe(true);
  });

  it("rejects a password that does not match the hash", async () => {
    const passwordHash = await hashPassword("correct-test-password");

    await expect(
      verifyPassword(passwordHash, "incorrect-test-password")
    ).resolves.toBe(false);
  });
});
