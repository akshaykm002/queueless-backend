// Test environment variables must be set before application modules are imported.
// This ensures Zod validation in src/config/env.ts passes without a live MongoDB
// connection or real JWT secrets.
process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.API_PREFIX = "/api/v1";
process.env.MONGODB_URI = "mongodb://localhost:27017/queueless_test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-do-not-use-in-production";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-do-not-use-in-production";
process.env.CORS_ORIGIN = "http://localhost:5173";
