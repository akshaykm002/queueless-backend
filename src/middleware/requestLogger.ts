import { pinoHttp } from "pino-http";
import pinoPretty from "pino-pretty";
import type { IncomingMessage, ServerResponse } from "node:http";

const isDevelopment = process.env.NODE_ENV === "development";

const requestLogger = pinoHttp<IncomingMessage, ServerResponse>({
  stream: isDevelopment
    ? pinoPretty({
        colorize: true,
        translateTime: "SYS:standard",
        ignore: "pid,hostname",
      })
    : process.stdout,
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
  ],
  serializers: {
    req: (req: IncomingMessage) => ({
      method: req.method,
      url: req.url,
      headers: {
        ...req.headers,
        authorization: req.headers.authorization ? "[Redacted]" : undefined,
        cookie: req.headers.cookie ? "[Redacted]" : undefined,
      },
    }),
  },
});

export default requestLogger;
