import { z } from "zod";
import "./_openapi-init";

const Vec3Schema = z
  .object({
    x: z.number(),
    y: z.number(),
    z: z.number(),
  })
  .openapi("Vec3", {
    description: "3D ベクトル。座標系は Unity 準拠 (右手 / Y-up / meter)。",
    example: { x: 0, y: 1, z: -2 },
  });

export const TransformSchema = z
  .object({
    position: Vec3Schema,
    rotation: Vec3Schema,
    scale: Vec3Schema,
  })
  .openapi("Transform", {
    description: "MR 空間内での要素の配置情報 (位置 / 回転 [度] / スケール)。",
    example: {
      position: { x: 0, y: 1.5, z: -2 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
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

export const TextElementSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "e1111111-1111-4111-8111-111111111111" }),
    type: z.literal("text"),
    transform: TransformSchema,
    text: z.string().openapi({ example: "Hello MR" }),
    fontSize: z.number().positive().openapi({ example: 24 }),
    fontColor: z.string().min(1).openapi({ example: "#000000" }),
    fontFamily: z.string().min(1).openapi({ example: "Inter" }),
    fontWeight: z.enum(["normal", "bold"]),
    textAlign: z.enum(["left", "center", "right"]),
  })
  .openapi("TextElement", {
    description: "テキスト要素。MR 上ではビルボード表示を想定。",
  });
export type TextElement = z.infer<typeof TextElementSchema>;

const ModelElementCore = {
  id: z.string().uuid().openapi({ example: "e2222222-2222-4222-8222-222222222222" }),
  type: z.literal("model"),
  transform: TransformSchema,
  assetId: z.string().uuid().openapi({
    description: "参照する 3D モデル (.fbx) のアセット ID。",
    example: "3f8a0c0a-1111-4222-8333-444455556666",
  }),
  displayName: z.string().openapi({ example: "ロボット" }),
} as const;

export const StoredModelElementSchema = z.object(ModelElementCore).openapi("StoredModelElement", {
  description: "DB 永続化形 / 入力形のモデル要素 (src を持たない)。",
});
export type StoredModelElement = z.infer<typeof StoredModelElementSchema>;

export const ModelElementSchema = z
  .object({
    ...ModelElementCore,
    src: z.string().url().optional().openapi({
      description:
        "Supabase Storage の Public URL。backend がレスポンス組み立て時に assetId から解決する read-only フィールド。",
    }),
  })
  .openapi("ModelElement", {
    description: "レスポンス用モデル要素。src に解決済み URL が入る。",
  });
export type ModelElement = z.infer<typeof ModelElementSchema>;

const ImageElementCore = {
  id: z.string().uuid().openapi({ example: "e4444444-4444-4444-8444-444444444444" }),
  type: z.literal("image"),
  transform: TransformSchema,
  assetId: z.string().uuid().openapi({
    description: "参照する画像 (png / jpeg / webp) のアセット ID。",
    example: "cccccccc-1111-4222-8333-444455556666",
  }),
  alt: z.string().optional().openapi({ example: "図解" }),
} as const;

export const StoredImageElementSchema = z.object(ImageElementCore).openapi("StoredImageElement", {
  description: "DB 永続化形 / 入力形の画像要素 (src を持たない)。",
});
export type StoredImageElement = z.infer<typeof StoredImageElementSchema>;

export const ImageElementSchema = z
  .object({
    ...ImageElementCore,
    src: z.string().url().optional().openapi({
      description:
        "Supabase Storage の Public URL。backend がレスポンス組み立て時に assetId から解決する read-only フィールド。",
    }),
  })
  .openapi("ImageElement", {
    description: "レスポンス用画像要素。src に解決済み URL が入る。",
  });
export type ImageElement = z.infer<typeof ImageElementSchema>;

export const ShapeElementSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "e5555555-5555-4555-8555-555555555555" }),
    type: z.literal("shape"),
    transform: TransformSchema,
    shape: z.enum(["rectangle", "ellipse"]),
    fillColor: z.string().min(1).openapi({ example: "#ff0066" }),
    strokeColor: z.string().min(1).openapi({ example: "#000000" }),
    strokeWidth: z.number().nonnegative().openapi({ example: 2 }),
  })
  .openapi("ShapeElement", {
    description: "図形要素 (矩形 / 楕円)。",
  });
export type ShapeElement = z.infer<typeof ShapeElementSchema>;

// -----------------------------------------------------------
// Element unions
// -----------------------------------------------------------

export const SlideElementSchema = z
  .discriminatedUnion("type", [
    TextElementSchema,
    ModelElementSchema,
    ImageElementSchema,
    ShapeElementSchema,
  ])
  .openapi("SlideElement", {
    description: "レスポンス用スライド要素のユニオン。`type` で分岐する。",
  });
export type SlideElement = z.infer<typeof SlideElementSchema>;

export const StoredSlideElementSchema = z
  .discriminatedUnion("type", [
    TextElementSchema,
    StoredModelElementSchema,
    StoredImageElementSchema,
    ShapeElementSchema,
  ])
  .openapi("StoredSlideElement", {
    description: "DB 永続化形 / 入力形スライド要素のユニオン。model / image は src を持たない。",
  });
export type StoredSlideElement = z.infer<typeof StoredSlideElementSchema>;

// -----------------------------------------------------------
// SlideContent
// -----------------------------------------------------------

export const SlideContentSchema = z
  .object({
    elements: z.array(SlideElementSchema),
    background: z.string().min(1).openapi({
      description: "スライド背景色 (CSS color)。MR 側ではスカイドーム色として解釈する。",
      example: "#ffffff",
    }),
    notes: z.string().openapi({
      description: "発表者ノート。MR には送らず、WebApp の発表者ビュー用。",
      example: "",
    }),
  })
  .openapi("SlideContent", {
    description: "レスポンス用スライド内容。model / image 要素は src 解決済み。",
  });
export type SlideContent = z.infer<typeof SlideContentSchema>;

export const StoredSlideContentSchema = z
  .object({
    elements: z.array(StoredSlideElementSchema),
    background: z.string().min(1).openapi({ example: "#ffffff" }),
    notes: z.string().openapi({ example: "" }),
  })
  .openapi("StoredSlideContent", {
    description: "DB 永続化形 / 入力形スライド内容。",
  });
export type StoredSlideContent = z.infer<typeof StoredSlideContentSchema>;
