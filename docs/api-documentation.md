# API Documentation

Swagger UI is available at [`/api-docs`](http://localhost:5000/api-docs), and the raw OpenAPI 3.1 specification is available at `/api-docs.json`.

The specification is maintained in `src/docs/openApi.ts`. Add operations there as API routes are introduced, referencing the reusable error responses and schemas in `components`. JWT Bearer authentication is configured globally; public operations, such as the health check, explicitly opt out.

The current documented endpoint is `GET /api/v1/health`. Its response includes `success`, `message`, an ISO 8601 `timestamp`, and process `uptime` in seconds.

The documentation endpoint tests run with `npm test` and import the Express app directly. They do not start the server or connect to MongoDB.
