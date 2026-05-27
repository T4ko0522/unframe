import { z } from "zod";
import "./_openapi-init";

export const ErrorCodeSchema = z
  .enum([
    "validation_error",
    "not_found",
    "conflict",
    "payload_too_large",
    "unsupported_media_type",
    "internal_error",
  ])
  .openapi("ErrorCode", {
    description:
      "API エラー種別。HTTP ステータスとは別軸で、クライアントが分岐に使う安定識別子。" +
      "対応表は docs/api/backend-responses.md 「共通エラー形」を参照。",
    example: "validation_error",
  });

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ErrorBodySchema = z
  .object({
    code: ErrorCodeSchema,
    message: z.string().openapi({
      description: "人間向けの簡潔なエラー説明 (デバッグ用)。UI 表示にそのまま使わない。",
      example: "Request validation failed",
    }),
    details: z
      .unknown()
      .optional()
      .openapi({
        description:
          "code に応じた補助情報。validation_error の場合は Zod issues 配列、" +
          "参照不整合の場合は { field, missing[] } のような構造を取る。",
      }),
  })
  .openapi("ErrorBody", {
    description: "エラー応答 body の中身 (error フィールドの値)。",
  });

export const ErrorResponseSchema = z
  .object({
    error: ErrorBodySchema,
  })
  .openapi("ErrorResponse", {
    description: "全エラーレスポンスの共通形。ステータスコードによらず必ずこの形を返す。",
    example: {
      error: {
        code: "validation_error",
        message: "Request validation failed",
        details: [
          {
            path: ["sizeBytes"],
            message: "Number must be less than or equal to 52428800",
            code: "too_big",
          },
        ],
      },
    },
  });

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
