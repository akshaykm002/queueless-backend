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
    "/api/v1/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a clinic owner",
        operationId: "registerClinicOwner",
        description:
          "Creates a clinic and its owner. Returns the access token in JSON and issues the refresh token only as an HttpOnly cookie.",
        security: [],
        parameters: [{ $ref: "#/components/parameters/AuthOrigin" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RegisterRequest" },
            },
          },
        },
        responses: {
          "201": {
            $ref: "#/components/responses/AuthResult",
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "403": {
            $ref: "#/components/responses/Forbidden",
          },
          "409": {
            $ref: "#/components/responses/Conflict",
          },
          "500": {
            $ref: "#/components/responses/InternalServerError",
          },
        },
      },
    },
    "/api/v1/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in",
        operationId: "login",
        description:
          "Authenticates a user. Returns the access token in JSON and issues the refresh token only as an HttpOnly cookie.",
        security: [],
        parameters: [{ $ref: "#/components/parameters/AuthOrigin" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginRequest" },
            },
          },
        },
        responses: {
          "200": {
            $ref: "#/components/responses/AuthResult",
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "403": {
            $ref: "#/components/responses/Forbidden",
          },
          "500": {
            $ref: "#/components/responses/InternalServerError",
          },
        },
      },
    },
    "/api/v1/auth/refresh": {
      post: {
        tags: ["Authentication"],
        summary: "Rotate refresh token",
        operationId: "refreshAuthentication",
        description:
          "Rotates the refresh token from the HttpOnly cookie and returns a new access token in JSON. The new refresh token is only set as a cookie.",
        security: [{ RefreshTokenCookie: [] }],
        parameters: [{ $ref: "#/components/parameters/AuthOrigin" }],
        responses: {
          "200": {
            $ref: "#/components/responses/AuthResult",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "403": {
            $ref: "#/components/responses/Forbidden",
          },
          "409": {
            $ref: "#/components/responses/Conflict",
          },
          "500": {
            $ref: "#/components/responses/InternalServerError",
          },
        },
      },
    },
    "/api/v1/auth/logout": {
      post: {
        tags: ["Authentication"],
        summary: "Log out",
        operationId: "logout",
        description:
          "Revokes the refresh session and expires the HttpOnly refresh-token cookie.",
        security: [{ RefreshTokenCookie: [] }],
        parameters: [{ $ref: "#/components/parameters/AuthOrigin" }],
        responses: {
          "200": {
            $ref: "#/components/responses/LogoutSuccess",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "403": {
            $ref: "#/components/responses/Forbidden",
          },
          "500": {
            $ref: "#/components/responses/InternalServerError",
          },
        },
      },
    },
    "/api/v1/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the current user",
        operationId: "getCurrentUser",
        description:
          "Returns the authenticated user's active organization and current database-backed role.",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": {
            description: "The current user and organization.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MeResponse" },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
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
      RegisterRequest: {
        type: "object",
        additionalProperties: false,
        required: ["organizationName", "displayName", "email", "password"],
        properties: {
          organizationName: {
            type: "string",
            minLength: 1,
            pattern: "\\S",
            description:
              "Clinic name; whitespace is trimmed before the 1-120 character limit is applied.",
          },
          displayName: {
            type: "string",
            minLength: 1,
            pattern: "\\S",
            description:
              "Owner's display name; whitespace is trimmed before the 1-120 character limit is applied.",
          },
          email: {
            type: "string",
            format: "email",
            description:
              "Whitespace is trimmed, then the address is validated (maximum 254 characters) and lowercased.",
          },
          password: {
            type: "string",
            format: "password",
            writeOnly: true,
            minLength: 12,
            maxLength: 128,
          },
        },
      },
      LoginRequest: {
        type: "object",
        additionalProperties: false,
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            description:
              "Whitespace is trimmed, then the address is validated (maximum 254 characters) and lowercased.",
          },
          password: {
            type: "string",
            format: "password",
            writeOnly: true,
            minLength: 1,
            maxLength: 128,
          },
        },
      },
      AuthenticatedUser: {
        type: "object",
        required: ["id", "organizationId", "displayName", "email", "role"],
        properties: {
          id: { type: "string" },
          organizationId: { type: "string" },
          displayName: { type: "string" },
          email: { type: "string", format: "email" },
          role: {
            type: "string",
            enum: ["owner", "admin", "staff"],
          },
        },
      },
      Organization: {
        type: "object",
        required: ["id", "name", "slug"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          slug: { type: "string" },
        },
      },
      AuthResultData: {
        type: "object",
        required: ["accessToken", "user", "organization"],
        properties: {
          accessToken: {
            type: "string",
            description: "Short-lived JWT for Authorization: Bearer requests.",
          },
          user: { $ref: "#/components/schemas/AuthenticatedUser" },
          organization: { $ref: "#/components/schemas/Organization" },
        },
      },
      AuthResultResponse: {
        type: "object",
        required: ["success", "data"],
        properties: {
          success: { type: "boolean", const: true },
          data: { $ref: "#/components/schemas/AuthResultData" },
        },
      },
      MeResponse: {
        type: "object",
        required: ["success", "data"],
        properties: {
          success: { type: "boolean", const: true },
          data: {
            type: "object",
            required: ["user", "organization"],
            properties: {
              user: {
                type: "object",
                required: ["id", "displayName", "email", "role"],
                properties: {
                  id: { type: "string" },
                  displayName: { type: "string" },
                  email: { type: "string", format: "email" },
                  role: {
                    type: "string",
                    enum: ["owner", "admin", "staff"],
                  },
                },
              },
              organization: { $ref: "#/components/schemas/Organization" },
            },
          },
        },
      },
      LogoutResponse: {
        type: "object",
        required: ["success", "message"],
        properties: {
          success: { type: "boolean", const: true },
          message: { type: "string", const: "Logged out" },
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
            description:
              "A safe error description. Production responses do not include internal error details.",
          },
        },
      },
    },
    parameters: {
      AuthOrigin: {
        name: "Origin",
        in: "header",
        required: true,
        description:
          "Required for cookie-based authentication. Must exactly match the configured frontend CORS_ORIGIN.",
        schema: {
          type: "string",
          format: "uri",
        },
      },
    },
    headers: {
      RefreshTokenCookie: {
        description:
          "HttpOnly refreshToken cookie scoped to /api/v1/auth. SameSite follows configuration; Secure is enabled in production and always when SameSite=None.",
        schema: { type: "string" },
      },
      ClearedRefreshTokenCookie: {
        description:
          "Expires the HttpOnly refreshToken cookie using the same path and security attributes.",
        schema: { type: "string" },
      },
    },
    responses: {
      AuthResult: {
        description:
          "Authentication succeeded. The access token is in the JSON body; the refresh token is only in the HttpOnly cookie.",
        headers: {
          "Set-Cookie": {
            $ref: "#/components/headers/RefreshTokenCookie",
          },
        },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AuthResultResponse" },
          },
        },
      },
      LogoutSuccess: {
        description: "The refresh session was revoked.",
        headers: {
          "Set-Cookie": {
            $ref: "#/components/headers/ClearedRefreshTokenCookie",
          },
        },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/LogoutResponse" },
          },
        },
      },
      BadRequest: {
        description: "The request body failed validation.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Unauthorized: {
        description:
          "Authentication is required, or credentials or tokens are invalid or expired.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Forbidden: {
        description:
          "The Origin is missing or does not match the configured frontend origin, or the action is forbidden.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Conflict: {
        description:
          "The account or organization already exists, or a concurrent refresh conflict occurred.",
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
      RefreshTokenCookie: {
        type: "apiKey",
        in: "cookie",
        name: "refreshToken",
        description:
          "HttpOnly refresh JWT managed by the server; sent automatically by the browser to the authentication endpoints.",
      },
    },
  },
} satisfies OpenAPIV3_1.Document;

export default openApiSpec;
