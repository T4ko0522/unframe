import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { HealthResponseSchema } from "@unframe/contracts/api";

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["system"],
  summary: "Liveness probe",
  description: "プロセスが応答可能であることを返す。DB 接続は確認しない。",
  responses: {
    200: {
      description: "サービスが応答可能",
      content: {
        "application/json": { schema: HealthResponseSchema },
      },
    },
  },
});

export const healthApp = new OpenAPIHono().openapi(healthRoute, (c) =>
  c.json({
    status: "ok" as const,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }),
);
