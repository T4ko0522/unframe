import { z } from "zod";

const Vec3Schema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
});

export const TransformSchema = z.object({
  position: Vec3Schema,
  rotation: Vec3Schema,
  scale: Vec3Schema,
});

export type Transform = z.infer<typeof TransformSchema>;

// -----------------------------------------------------------
// Element schemas
// -----------------------------------------------------------
// 設計:
//   - SlideElementSchema       : response 用。image / model に `src?` を持つ
//     (backend が join で補完する read-only フィールド)
//   - StoredSlideElementSchema : DB jsonb 永続化形 / write 入力形。`src` を持たない
// この分離により「`src` は backend がレスポンス組み立て時にしか付与しない」
// という規約を型で強制する。

export const TextElementSchema = z.object({
  id: z.string().uuid(),
  type: z.literal("text"),
  transform: TransformSchema,
  text: z.string(),
  fontSize: z.number().positive(),
  fontColor: z.string().min(1),
  fontFamily: z.string().min(1),
  fontWeight: z.enum(["normal", "bold"]),
  textAlign: z.enum(["left", "center", "right"]),
});
export type TextElement = z.infer<typeof TextElementSchema>;

const ModelElementCore = {
  id: z.string().uuid(),
  type: z.literal("model"),
  transform: TransformSchema,
  assetId: z.string().uuid(),
  displayName: z.string(),
} as const;

export const StoredModelElementSchema = z.object(ModelElementCore);
export type StoredModelElement = z.infer<typeof StoredModelElementSchema>;

export const ModelElementSchema = z.object({
  ...ModelElementCore,
  src: z.string().url().optional(),
});
export type ModelElement = z.infer<typeof ModelElementSchema>;

const ImageElementCore = {
  id: z.string().uuid(),
  type: z.literal("image"),
  transform: TransformSchema,
  assetId: z.string().uuid(),
  alt: z.string().optional(),
} as const;

export const StoredImageElementSchema = z.object(ImageElementCore);
export type StoredImageElement = z.infer<typeof StoredImageElementSchema>;

export const ImageElementSchema = z.object({
  ...ImageElementCore,
  src: z.string().url().optional(),
});
export type ImageElement = z.infer<typeof ImageElementSchema>;

export const ShapeElementSchema = z.object({
  id: z.string().uuid(),
  type: z.literal("shape"),
  transform: TransformSchema,
  shape: z.enum(["rectangle", "ellipse"]),
  fillColor: z.string().min(1),
  strokeColor: z.string().min(1),
  strokeWidth: z.number().nonnegative(),
});
export type ShapeElement = z.infer<typeof ShapeElementSchema>;

// -----------------------------------------------------------
// Element unions
// -----------------------------------------------------------

export const SlideElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  ModelElementSchema,
  ImageElementSchema,
  ShapeElementSchema,
]);
export type SlideElement = z.infer<typeof SlideElementSchema>;

export const StoredSlideElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  StoredModelElementSchema,
  StoredImageElementSchema,
  ShapeElementSchema,
]);
export type StoredSlideElement = z.infer<typeof StoredSlideElementSchema>;

// -----------------------------------------------------------
// SlideContent
// -----------------------------------------------------------

export const SlideContentSchema = z.object({
  elements: z.array(SlideElementSchema),
  background: z.string().min(1),
  notes: z.string(),
});
export type SlideContent = z.infer<typeof SlideContentSchema>;

export const StoredSlideContentSchema = z.object({
  elements: z.array(StoredSlideElementSchema),
  background: z.string().min(1),
  notes: z.string(),
});
export type StoredSlideContent = z.infer<typeof StoredSlideContentSchema>;
