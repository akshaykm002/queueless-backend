
import { env } from "./config/env.js";
import { connectDB, disconnectDB } from "./infrastructure/database/connection.js";
import app from "./app.js";
import logger from "./config/logger.js";

await connectDB();

const server = app.listen(env.PORT, () => {
  logger.info(`QueueLess server running on port ${env.PORT}`);
  logger.info(`Environment: ${env.NODE_ENV}`);
});

let isShuttingDown = false;
let shutdownTimer: NodeJS.Timeout | null = null;
let shutdownError: Error | null = null;

const SHUTDOWN_TIMEOUT_MS = 10_000;

const shutdown = async (signal: string) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info(`\n${signal} received. Starting graceful shutdown...`);

  shutdownTimer = setTimeout(() => {
    logger.warn(
      `Graceful shutdown timed out after ${SHUTDOWN_TIMEOUT_MS}ms. Force-closing connections...`
    );
    shutdownError = new Error(
      `Graceful shutdown timed out after ${SHUTDOWN_TIMEOUT_MS}ms`
    );
    server.closeAllConnections();
  }, SHUTDOWN_TIMEOUT_MS);

  // Close HTTP server (stops accepting new connections)
  try {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
    logger.info("HTTP server closed");
  } catch (error) {
    const err = error as Error;
    logger.error({ message: err.message }, "Error closing HTTP server");
    shutdownError = err;
  }

  // Clear the HTTP shutdown timeout immediately after server.close() settles
  if (shutdownTimer) {
    clearTimeout(shutdownTimer);
    shutdownTimer = null;
  }

  // Always attempt MongoDB disconnection, even if HTTP shutdown fails
  try {
    await disconnectDB();
  } catch (error) {
    const err = error as Error;
    logger.error({ message: err.message }, "Error disconnecting MongoDB");
    if (!shutdownError) {
      shutdownError = err;
    }
  }

  if (shutdownError) {
    process.exit(1);
  } else {
    process.exit(0);
  }
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
