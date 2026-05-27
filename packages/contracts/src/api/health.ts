import { z } from "zod";
import "./_openapi-init";

export const HealthResponseSchema = z
  .object({
    status: z.literal("ok").openapi({
      description: "サービスが応答可能であることを示す固定値。",
      example: "ok",
    }),
    uptime: z.number().nonnegative().openapi({
      description: "プロセス起動からの経過秒。Worker isolate ごとにリセットされる。",
      example: 123.456,
    }),
    timestamp: z.string().datetime({ offset: true }).openapi({
      description: "サーバ側の現在時刻 (ISO 8601 / UTC)。",
      example: "2026-05-19T12:00:00.000Z",
    }),
  })
  .openapi("HealthResponse", {
    description: "GET /health のレスポンス。DB / Storage の到達性は確認しない liveness プローブ。",
  });

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
