import { z } from "zod";
import { SlideContentSchema, StoredSlideContentSchema } from "./slide-content";

// -----------------------------------------------------------
// 入力 (client → server)
// -----------------------------------------------------------

export const SlidePayloadSchema = z.object({
  content: StoredSlideContentSchema,
});
export type SlidePayload = z.infer<typeof SlidePayloadSchema>;

export const CreatePresentationRequestSchema = z.object({
  title: z.string().min(1).max(255),
  thumbnailAssetId: z.string().uuid().nullish(),
  // slides 省略時はサーバが空の 1 枚を自動生成する
  slides: z.array(SlidePayloadSchema).min(1).optional(),
});
export type CreatePresentationRequest = z.infer<typeof CreatePresentationRequestSchema>;

export const UpdatePresentationRequestSchema = z
  .object({
    title: z.string().min(1).max(255).optional(),
    thumbnailAssetId: z.string().uuid().nullable().optional(),
    // slides を渡すと配列丸ごと置換 (差分パッチではない)
    slides: z.array(SlidePayloadSchema).min(1).optional(),
  })
  .refine(
    (v) => v.title !== undefined || v.thumbnailAssetId !== undefined || v.slides !== undefined,
    { message: "At least one of title / thumbnailAssetId / slides must be provided" },
  );
export type UpdatePresentationRequest = z.infer<typeof UpdatePresentationRequestSchema>;

// -----------------------------------------------------------
// 出力 (server → client)
// -----------------------------------------------------------

export const PresentationCreatedResponseSchema = z.object({
  id: z.string().uuid(),
});

export const PresentationSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  thumbnailUrl: z.string().url().nullable(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type PresentationSummary = z.infer<typeof PresentationSummarySchema>;

export const PresentationListResponseSchema = z.object({
  presentations: z.array(PresentationSummarySchema),
});
export type PresentationListResponse = z.infer<typeof PresentationListResponseSchema>;

export const PresentationSlideSchema = z.object({
  id: z.string().uuid(),
  orderIndex: z.number().int().nonnegative(),
  content: SlideContentSchema,
});

export const PresentationSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  thumbnailUrl: z.string().url().nullable(),
  slides: z.array(PresentationSlideSchema).min(1),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type Presentation = z.infer<typeof PresentationSchema>;
