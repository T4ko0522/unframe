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

export const TextElementSchema = z.object({
  id: z.string().uuid(),
  type: z.literal("text"),
  transform: TransformSchema,
  text: z.string(),
});

export const ModelElementSchema = z.object({
  id: z.string().uuid(),
  type: z.literal("model"),
  transform: TransformSchema,
  assetId: z.string().uuid(),
});

export const ImageElementSchema = z.object({
  id: z.string().uuid(),
  type: z.literal("image"),
  transform: TransformSchema,
  assetId: z.string().uuid(),
});

export const SlideElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  ModelElementSchema,
  ImageElementSchema,
]);

export type SlideElement = z.infer<typeof SlideElementSchema>;

export const SlideContentSchema = z.object({
  elements: z.array(SlideElementSchema),
});

export type SlideContent = z.infer<typeof SlideContentSchema>;
