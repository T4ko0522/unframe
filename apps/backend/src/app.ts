import { OpenAPIHono } from "@hono/zod-openapi";
import { apiReference } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import type { AppEnv } from "./types";
import { contextMiddleware, type ContextDeps } from "./middleware/context";
import { parseCorsOrigins } from "./lib/env";
import { ApiError, errorResponseBody, statusForCode, zodIssues } from "./lib/errors";
import { assetsApp } from "./routes/assets";
import { healthApp } from "./routes/health";
import { manifestApp } from "./routes/manifest";
import { presentationsApp } from "./routes/presentations";

export interface CreateAppOptions {
  deps?: Partial<ContextDeps>;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          errorResponseBody(
            "validation_error",
            "Request validation failed",
            zodIssues(result.error),
          ),
          statusForCode("validation_error"),
        );
      }
    },
  });

  app.use("*", async (c, next) => {
    const origins = parseCorsOrigins(c.env.CORS_ORIGINS ?? "");
    return cors({
      origin: (origin) => (origins.includes(origin) ? origin : (origins[0] ?? "")),
      allowMethods: ["GET", "POST", "PUT", "OPTIONS"],
      allowHeaders: ["Content-Type"],
    })(c, next);
  });

  app.use("*", contextMiddleware(options.deps));

  app.onError((err, c) => {
    if (err instanceof ApiError) {
      return c.json(errorResponseBody(err.code, err.message, err.details), statusForCode(err.code));
    }
    if (err instanceof ZodError) {
      return c.json(
        errorResponseBody("validation_error", "Request validation failed", zodIssues(err)),
        statusForCode("validation_error"),
      );
    }
    if (err instanceof HTTPException && err.status >= 400 && err.status < 500) {
      const code = err.status === 404 ? "not_found" : "validation_error";
      return c.json(errorResponseBody(code, err.message), err.status);
    }
    const logger = c.get("logger");
    logger?.error("unhandled error", { name: err.name, message: err.message, stack: err.stack });
    return c.json(
      errorResponseBody("internal_error", "Internal Server Error"),
      statusForCode("internal_error"),
    );
  });

  app.route("/", healthApp);
  app.route("/", assetsApp);
  app.route("/", presentationsApp);
  app.route("/", manifestApp);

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

  return app;
}

const app = createApp();
export type AppType = typeof app;
export default app;
