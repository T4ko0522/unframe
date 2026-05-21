import { z } from "zod";
import { TransformSchema } from "./slide-content";

export const ManifestAssetSchema = z.object({
  assetId: z.string().uuid(),
  url: z.string().url(),
  filename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
});

export type ManifestAsset = z.infer<typeof ManifestAssetSchema>;

const ManifestTextElementSchema = z.object({
  type: z.literal("text"),
  id: z.string().uuid(),
  transform: TransformSchema,
  text: z.string(),
});

const ManifestModelElementSchema = z.object({
  type: z.literal("model"),
  id: z.string().uuid(),
  transform: TransformSchema,
  asset: ManifestAssetSchema,
});

const ManifestImageElementSchema = z.object({
  type: z.literal("image"),
  id: z.string().uuid(),
  transform: TransformSchema,
  asset: ManifestAssetSchema,
});

const ManifestShapeElementSchema = z.object({
  type: z.literal("shape"),
  id: z.string().uuid(),
  transform: TransformSchema,
  shape: z.enum(["rectangle", "ellipse"]),
  fillColor: z.string(),
  strokeColor: z.string(),
  strokeWidth: z.number(),
});

export const ManifestElementSchema = z.discriminatedUnion("type", [
  ManifestTextElementSchema,
  ManifestModelElementSchema,
  ManifestImageElementSchema,
  ManifestShapeElementSchema,
]);

export type ManifestElement = z.infer<typeof ManifestElementSchema>;

export const ManifestSlideSchema = z.object({
  id: z.string().uuid(),
  orderIndex: z.number().int().nonnegative(),
  elements: z.array(ManifestElementSchema),
});

export const GetManifestResponseSchema = z.object({
  presentationId: z.string().uuid(),
  title: z.string(),
  slides: z.array(ManifestSlideSchema),
  updatedAt: z.string().datetime({ offset: true }),
});

export type GetManifestResponse = z.infer<typeof GetManifestResponseSchema>;
