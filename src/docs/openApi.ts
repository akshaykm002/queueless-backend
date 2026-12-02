import type { OpenAPIV3_1 } from "openapi-types";

const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "QueueLess API",
    version: "1.0.0",
    description: "API documentation for QueueLess.",
  },
  servers: [{ url: "/" }],
  security: [{ BearerAuth: [] }],
  paths: {
    "/api/v1/health": {
      get: {
        tags: ["Health"],
        summary: "Check API health",
        operationId: "getHealth",
        description:
          "Returns the current API status, response timestamp, and process uptime.",
        security: [],
        responses: {
          "200": {
            description: "The API is running.",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/HealthResponse",
                },
              },
            },
          },
          "500": {
            $ref: "#/components/responses/InternalServerError",
          },
        },
      },
    },
  },
  components: {
    schemas: {
      HealthResponse: {
        type: "object",
        required: ["success", "message", "timestamp", "uptime"],
        properties: {
          success: {
            type: "boolean",
            const: true,
            description: "Indicates the API is healthy.",
          },
          message: {
            type: "string",
            const: "QueueLess API is running",
          },
          timestamp: {
            type: "string",
            format: "date-time",
            description: "Time at which the health response was generated.",
          },
          uptime: {
            type: "number",
            minimum: 0,
            description: "Node.js process uptime in seconds.",
          },
        },
      },
      ErrorResponse: {
        type: "object",
        required: ["success", "message"],
        properties: {
          success: {
            type: "boolean",
            const: false,
          },
          message: {
            type: "string",
            description: "Description of the error.",
          },
        },
      },
    },
    responses: {
      BadRequest: {
        description: "The request is invalid.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Unauthorized: {
        description: "Authentication is required or the credentials are invalid.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      NotFound: {
        description: "The requested route was not found.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      InternalServerError: {
        description: "An unexpected server error occurred.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
    },
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Enter a JWT access token.",
      },
    },
  },
} satisfies OpenAPIV3_1.Document;

export default openApiSpec;
