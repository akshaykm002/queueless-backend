# QueueLess Logging Architecture

This document describes the structured logging implementation for the QueueLess backend using [Pino](https://getpino.io/).

## Overview

QueueLess uses **Pino**, a high-performance structured logger for Node.js, to replace all `console.log` / `console.error` calls. Logs are emitted as structured JSON (production) or human-readable pretty-printed output (development), making them suitable for ingestion by log aggregation systems.

## Files

| File | Purpose |
|------|---------|
| `src/config/logger.ts` | Centralized Pino logger instance (singleton) |
| `src/middleware/requestLogger.ts` | Express middleware for HTTP request/response logging via `pino-http` |
| `src/server.ts` | Application lifecycle logging (startup, shutdown, errors) |
| `src/infrastructure/database/connection.ts` | Database connection lifecycle logging |
| `src/shared/errors/errorHandler.ts` | Centralized error logging with request context |
| `docs/logging.md` | This document |

## Log Levels

| Environment | Level | Meaning |
|-------------|-------|---------|
| Development | `debug` | All logs including verbose debug output |
| Production | `info` | Informational and above (`warn`, `error`) |

Pino's standard levels are available: `trace`, `debug`, `info`, `warn`, `error`, `fatal`.

## HTTP Request Logging

HTTP requests are logged by `pino-http` middleware registered in `src/app.ts`. Pino-http uses **completion-based logging**: it emits a single log line when the request completes (i.e., when the response finishes), not when the request is received. Each log line includes:

- **Request completion**: method, URL, status code, response time, and headers (with sensitive headers redacted)

The middleware attaches a child logger to `req.log`, available in route handlers for request-scoped logging.

### Request Logging Rules

1. **Request bodies are never logged.** The `req` serializer explicitly omits the body.
2. **No duplicate logs.** `pino-http` is the sole HTTP logging middleware; no additional request logging is added elsewhere.
3. **Sensitive headers redacted.** `authorization` and `cookie` headers are replaced with `[Redacted]` in both the `pino-http` serializer and the central logger's redaction rules.
4. **Output format matches the central logger.** In development, `pino-http` writes through `pino-pretty` for human-readable output. In production, it writes structured JSON to stdout.

## Sensitive Data Redaction

The following fields are redacted at serialization time by the central Pino logger and replaced with `[Redacted]`:

- `req.headers.authorization`
- `req.headers.cookie`
- `headers.authorization`
- `headers.cookie`
- `authorization`
- `cookie`
- `password`
- `token`
- `accessToken`
- `refreshToken`

Redaction happens before any log line is written, ensuring credentials and tokens never appear in log output in either development or production.

## Usage

### Importing the central logger

```typescript
import logger from "../config/logger.js";

logger.info("Service started");
logger.error({ message: err.message }, "Database connection failed");
logger.debug("Debug details: %s", details);
```

### Request-scoped logging (inside route handlers)

`pino-http` attaches a child logger to `req.log` that includes the request ID:

```typescript
app.get("/api/v1/resource", (req, res) => {
  req.log.info("Fetching resource");
  // ...
});
```

## Log Output Format

### Development (`NODE_ENV=development`)

Pretty-printed, colorized output to stdout via `pino-pretty`:

```text
[2026-12-02T12:00:00.000Z] INFO (12345): QueueLess server running on port 5000
```

### Production (`NODE_ENV=production`)

Structured JSON to stdout, optimized for log collectors:

```json
{"level":30,"time":1733150400000,"pid":12345,"hostname":"host","msg":"QueueLess server running on port 5000","v":1}
```

## Migration from `console.log`

All `console.log` and `console.error` calls in application code have been replaced with Pino logger calls:

| Before | After |
|--------|-------|
| `console.log("msg")` | `logger.info("msg")` |
| `console.error("msg")` | `logger.error({ ... }, "msg")` |
| `console.warn("msg")` | `logger.warn("msg")` |

**Exception:** `src/config/env.ts` retains `console.error` for environment validation failures because the centralized logger is not imported there (circular dependency / bootstrap concern).
