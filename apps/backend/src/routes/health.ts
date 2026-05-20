import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { HealthResponseSchema } from "@unframe/contracts/api";
import type { AppEnv } from "../types";

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["system"],
  summary: "Liveness probe",
  description: "プロセスが応答可能であることを返す。DB 接続は確認しない。",
  responses: {
    200: {
      description: "サービスが応答可能",
      content: { "application/json": { schema: HealthResponseSchema } },
    },
  },
});

let processStart: number | null = null;
function uptimeSeconds(): number {
  if (processStart === null) processStart = Date.now();
  return (Date.now() - processStart) / 1000;
}

export const healthApp = new OpenAPIHono<AppEnv>().openapi(healthRoute, (c) =>
  c.json({
    status: "ok" as const,
    uptime: uptimeSeconds(),
    timestamp: new Date().toISOString(),
  }),
);
