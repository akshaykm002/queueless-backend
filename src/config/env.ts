
import "dotenv/config";
import { z } from "zod";

const tokenTtlSchema = z
  .string()
  .regex(/^[1-9]\d*[smhd]$/, "Use a positive duration such as 15m or 30d");

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().int().positive().default(5000),

  API_PREFIX: z.string().default("/api/v1"),

  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(1, "JWT_ACCESS_SECRET is required"),

  JWT_REFRESH_SECRET: z
    .string()
    .min(1, "JWT_REFRESH_SECRET is required"),

  JWT_ACCESS_TTL: tokenTtlSchema.default("15m"),

  JWT_REFRESH_TTL: tokenTtlSchema.default("30d"),

  JWT_ISSUER: z.string().min(1).default("queueless-api"),

  JWT_AUDIENCE: z.string().min(1).default("queueless-client"),

  REFRESH_COOKIE_SAME_SITE: z.enum(["lax", "none"]).default("lax"),

  CORS_ORIGIN: z
    .string()
    .min(1)
    .default("http://localhost:5173"),
}).superRefine((config, ctx) => {
  if (config.NODE_ENV === "production") {
    for (const secretName of [
      "JWT_ACCESS_SECRET",
      "JWT_REFRESH_SECRET",
    ] as const) {
      if (config[secretName].length < 32) {
        ctx.addIssue({
          code: "custom",
          path: [secretName],
          message: `${secretName} must be at least 32 characters in production`,
        });
      }
    }
  }

  if (
    config.REFRESH_COOKIE_SAME_SITE === "none" &&
    config.NODE_ENV !== "production"
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["REFRESH_COOKIE_SAME_SITE"],
      message: "SameSite=none requires production Secure cookies",
    });
  }
});

// Validate environment variables
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Environment validation failed:");

  for (const issue of parsedEnv.error.issues) {
    console.error(
      `- ${issue.path.join(".")}: ${issue.message}`
    );
  }

  process.exit(1);
}

// Export validated environment variables
export const env = parsedEnv.data;
