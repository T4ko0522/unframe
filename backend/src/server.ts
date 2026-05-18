import { serve } from "@hono/node-server";
import app from "./index";
import { env } from "./lib/env";
import { logger } from "./lib/logger";

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  logger.info({ port: info.port }, `Unframe backend listening on http://localhost:${info.port}`);
});

const shutdown = (signal: string) => {
  logger.info({ signal }, "Shutting down...");
  server.close(() => process.exit(0));
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
