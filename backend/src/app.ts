import { OpenAPIHono } from "@hono/zod-openapi";
import { apiReference } from "@scalar/hono-api-reference";
import { pinoLogger } from "hono-pino";
import { logger } from "./lib/logger";
import { healthApp } from "./routes/health";

const app = new OpenAPIHono();

app.use("*", pinoLogger({ pino: logger }));

app.route("/", healthApp);

app.doc("/openapi.json", {
  openapi: "3.1.0",
  info: {
    title: "Unframe Backend",
    version: "0.0.0",
    description: "MR プレゼンテーションアプリ Unframe のバックエンド API",
  },
});

app.get(
  "/docs",
  apiReference({
    pageTitle: "Unframe Backend API",
    theme: "kepler",
    layout: "modern",
    spec: { url: "/openapi.json" },
  }),
);

export type AppType = typeof app;

export default app;
