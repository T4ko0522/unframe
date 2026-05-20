import { z } from "zod";
import { SlideContentSchema } from "./slide-content";

export const SlidePayloadSchema = z.object({
  content: SlideContentSchema,
});

export const CreatePresentationRequestSchema = z.object({
  title: z.string().min(1).max(255),
  thumbnailAssetId: z.string().uuid().nullish(),
  slide: SlidePayloadSchema,
});

export type CreatePresentationRequest = z.infer<typeof CreatePresentationRequestSchema>;

export const UpdatePresentationRequestSchema = z
  .object({
    title: z.string().min(1).max(255).optional(),
    thumbnailAssetId: z.string().uuid().nullable().optional(),
    content: SlideContentSchema.optional(),
  })
  .refine(
    (v) => v.title !== undefined || v.thumbnailAssetId !== undefined || v.content !== undefined,
    { message: "At least one of title / thumbnailAssetId / content must be provided" },
  );

export type UpdatePresentationRequest = z.infer<typeof UpdatePresentationRequestSchema>;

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
  slide: PresentationSlideSchema,
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export type Presentation = z.infer<typeof PresentationSchema>;
