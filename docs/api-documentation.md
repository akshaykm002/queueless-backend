# API Documentation

Swagger UI is available at [`/api-docs`](http://localhost:5000/api-docs), and the raw OpenAPI 3.1 specification is available at `/api-docs.json`. The OpenAPI document in `src/docs/openApi.ts` is the source of truth for request and response schemas, status codes, and authentication requirements.

## Authentication

The authentication API supports clinic-owner registration, login, refresh-token rotation, logout, and retrieval of the current user. See the corresponding operations in Swagger for their exact request and response shapes.

The access JWT is returned in the JSON response and is used as a Bearer token for `GET /api/v1/auth/me`. The refresh JWT is never returned in JSON: the server sets it in an HttpOnly `refreshToken` cookie scoped to `/api/v1/auth`. Refresh rotates this cookie; logout revokes the refresh session and expires the cookie.

`Origin` is required on registration, login, refresh, and logout requests. Its value must exactly match the configured frontend `CORS_ORIGIN`. Cookie SameSite follows `REFRESH_COOKIE_SAME_SITE`; Secure is enabled in production and is always enabled for `SameSite=None`.

## Health

`GET /api/v1/health` is public. Its response includes `success`, `message`, an ISO 8601 `timestamp`, and process `uptime` in seconds.

The documentation endpoint tests run with `npm test` and import the Express app directly. They do not start the server or connect to MongoDB.
