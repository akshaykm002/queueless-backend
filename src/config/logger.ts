import { pino } from "pino";

const isDevelopment = process.env.NODE_ENV === "development";

const logger = pino(
  {
    level: isDevelopment ? "debug" : "info",
    transport: isDevelopment
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
            ignore: "pid,hostname",
          },
        }
      : undefined,
    redact: [
      "req.headers.authorization",
      "req.headers.cookie",
      "headers.authorization",
      "headers.cookie",
      "authorization",
      "cookie",
      "password",
      "token",
      "accessToken",
      "refreshToken",
    ],
  },
  isDevelopment ? undefined : process.stdout
);

export default logger;
