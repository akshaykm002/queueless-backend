# QueueLess Testing

This document describes the testing infrastructure for the QueueLess backend.

## Test Runner

QueueLess uses [Vitest](https://vitest.dev/) as the test runner and [Supertest](https://github.com/visionmedia/supertest) for HTTP assertions against the Express application.

## Project Structure

| File | Purpose |
|------|---------|
| `vitest.config.ts` | Vitest configuration (Node environment, test patterns, setup files) |
| `src/__tests__/setup.ts` | Sets test environment variables before any application module is imported |
| `src/__tests__/health.test.ts` | Health-check endpoint tests |
| `src/__tests__/notFound.test.ts` | 404 route handling tests |
| `src/__tests__/errorHandler.test.ts` | Centralized error handler tests (isolated Express app) |
| `docs/testing.md` | This document |

## No MongoDB Connection

Tests import `app` directly from `src/app.ts`, which does **not** connect to MongoDB. The database connection is only established in `src/server.ts`, which is never imported by tests. The `setup.ts` file provides dummy values for `MONGODB_URI`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET` so that Zod environment validation passes without `process.exit(1)`.

## Test Scripts

| Command | Description |
|---------|-------------|
| `npm test` | Run all tests once (CI mode) |
| `npm run test:watch` | Run tests in watch mode (development) |

## Test Coverage

1. **Health check** — `GET /api/v1/health` returns `200` with `{ success: true, message: "QueueLess API is running" }`
2. **404 handling** — Undefined routes return `404` with `{ success: false, message: "…not found…" }`
3. **Centralized error handler** — `AppError` instances return their status code and message; generic `Error` instances return `500` with `"Internal Server Error"`. Tested using an isolated Express app to avoid modifying production routes.

## Conventions

- ESM with `.js` extensions in imports (NodeNext resolution)
- TypeScript strict mode
- Test files colocated under `src/__tests__/`
- Vitest setup file runs before any test module to configure the environment
