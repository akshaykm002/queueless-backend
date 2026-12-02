import { createHash } from "node:crypto";

export const hashRefreshToken = (refreshToken: string): string =>
  createHash("sha256").update(refreshToken, "utf8").digest("hex");
