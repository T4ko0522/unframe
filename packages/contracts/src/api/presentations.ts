import { z } from "zod";
import "./_openapi-init";
import { SlideContentSchema, StoredSlideContentSchema } from "./slide-content";

// -----------------------------------------------------------
// 入力 (client → server)
// -----------------------------------------------------------

export const SlidePayloadSchema = z
  .object({
    content: StoredSlideContentSchema,
  })
  .openapi("SlidePayload", {
    description: "プレゼン作成 / 更新時に渡す 1 スライド分の入力。",
  });
export type SlidePayload = z.infer<typeof SlidePayloadSchema>;

export const CreatePresentationRequestSchema = z
  .object({
    title: z.string().min(1).max(255).openapi({
      description: "プレゼンタイトル。",
      example: "Demo",
    }),
    thumbnailAssetId: z.string().uuid().nullish().openapi({
      description:
        "サムネ画像のアセット ID。null / 省略可。実体は POST /assets/init で発行された ID。",
      example: "aaaaaaaa-1111-4222-8333-444455556666",
    }),
    // slides 省略時はサーバが空の 1 枚を自動生成する
    slides: z.array(SlidePayloadSchema).min(1).optional().openapi({
      description: "スライド配列 (順序は配列順)。省略時はサーバが空の 1 枚を自動生成する。",
    }),
  })
  .openapi("CreatePresentationRequest", {
    description: "POST /presentations のリクエスト body。",
    example: {
      title: "Demo",
      thumbnailAssetId: "aaaaaaaa-1111-4222-8333-444455556666",
      slides: [
        {
          content: {
            elements: [],
            background: "#ffffff",
            notes: "",
          },
        },
      ],
    },
  });
export type CreatePresentationRequest = z.infer<typeof CreatePresentationRequestSchema>;

export const UpdatePresentationRequestSchema = z
  .object({
    title: z.string().min(1).max(255).optional(),
    thumbnailAssetId: z.string().uuid().nullable().optional().openapi({
      description: "サムネを差し替え / 外す (null で外す)。アセット本体は削除されない。",
    }),
    // slides を渡すと配列丸ごと置換 (差分パッチではない)
    slides: z.array(SlidePayloadSchema).min(1).optional().openapi({
      description: "渡すと slides 配列を**丸ごと置換**する (差分パッチではない)。",
    }),
  })
  .refine(
    (v) => v.title !== undefined || v.thumbnailAssetId !== undefined || v.slides !== undefined,
    { message: "At least one of title / thumbnailAssetId / slides must be provided" },
  )
  .openapi("UpdatePresentationRequest", {
    description:
      "PUT /presentations/{id} のリクエスト body。title / thumbnailAssetId / slides の少なくとも 1 つが必須。",
  });
export type UpdatePresentationRequest = z.infer<typeof UpdatePresentationRequestSchema>;

// -----------------------------------------------------------
// 出力 (server → client)
// -----------------------------------------------------------

export const PresentationCreatedResponseSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "新規作成されたプレゼン ID。",
      example: "p0000000-0000-4000-8000-000000000001",
    }),
  })
  .openapi("PresentationCreatedResponse", {
    description: "POST /presentations の 201 レスポンス。",
  });

export const PresentationSummarySchema = z
  .object({
    id: z.string().uuid().openapi({ example: "p0000000-0000-4000-8000-000000000001" }),
    title: z.string().openapi({ example: "Demo" }),
    thumbnailUrl: z.string().url().nullable().openapi({
      description: "サムネの Public URL (未設定なら null)。",
      example:
        "https://placeholder.supabase.co/storage/v1/object/public/assets/aaaaaaaa-1111-4222-8333-444455556666.png",
    }),
    createdAt: z
      .string()
      .datetime({ offset: true })
      .openapi({ example: "2026-05-19T11:50:00.000Z" }),
    updatedAt: z
      .string()
      .datetime({ offset: true })
      .openapi({ example: "2026-05-19T12:30:00.000Z" }),
  })
  .openapi("PresentationSummary", {
    description: "一覧用の軽量プレゼン情報。slides は含まない。",
  });
export type PresentationSummary = z.infer<typeof PresentationSummarySchema>;

export const PresentationListResponseSchema = z
  .object({
    presentations: z.array(PresentationSummarySchema),
  })
  .openapi("PresentationListResponse", {
    description: "GET /presentations のレスポンス。created_at desc 順。",
  });
export type PresentationListResponse = z.infer<typeof PresentationListResponseSchema>;

export const PresentationSlideSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "s0000000-0000-4000-8000-000000000001" }),
    orderIndex: z.number().int().nonnegative().openapi({
      description: "プレゼン内での 0 始まりの並び順。",
      example: 0,
    }),
    content: SlideContentSchema,
  })
  .openapi("PresentationSlide", {
    description: "プレゼン内の 1 スライド (レスポンス形)。",
  });

export const PresentationSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "p0000000-0000-4000-8000-000000000001" }),
    title: z.string().openapi({ example: "Demo" }),
    thumbnailUrl: z.string().url().nullable().openapi({
      description: "サムネの Public URL (未設定なら null)。",
    }),
    slides: z.array(PresentationSlideSchema).min(1),
    createdAt: z
      .string()
      .datetime({ offset: true })
      .openapi({ example: "2026-05-19T11:50:00.000Z" }),
    updatedAt: z
      .string()
      .datetime({ offset: true })
      .openapi({ example: "2026-05-19T12:30:00.000Z" }),
  })
  .openapi("Presentation", {
    description:
      "GET /presentations/{id} および PUT /presentations/{id} のレスポンス。" +
      "WebApp の編集再開で使う完全形。",
  });
export type Presentation = z.infer<typeof PresentationSchema>;
