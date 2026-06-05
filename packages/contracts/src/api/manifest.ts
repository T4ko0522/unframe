import { z } from "zod";
import "./_openapi-init";
import { TransformSchema } from "./slide-content";

export const ManifestAssetResourceSchema = z
  .object({
    path: z.string().openapi({
      description: "モデルファイル内から参照される相対パス。例: 0.png, textures/baseColor.png",
      example: "0.png",
    }),
    url: z.string().url().openapi({
      description: "MR が直接 GET する外部リソース URL。",
      example: "https://placeholder.supabase.co/storage/v1/object/public/assets/0.png",
    }),
    filename: z.string().optional().openapi({ example: "0.png" }),
    mimeType: z.string().optional().openapi({ example: "image/png" }),
    sizeBytes: z.number().int().nonnegative().optional().openapi({ example: 2048 }),
  })
  .openapi("ManifestAssetResource", {
    description:
      "モデル本体とは別に取得が必要な外部リソース。指定されない場合、MR はFBX内蔵リソースとして扱う。",
  });

export const ManifestAssetSchema = z
  .object({
    assetId: z.string().uuid().openapi({ example: "3f8a0c0a-1111-4222-8333-444455556666" }),
    url: z.string().url().openapi({
      description: "Supabase Storage の Public URL (MR が直接 GET する)。",
      example:
        "https://placeholder.supabase.co/storage/v1/object/public/assets/3f8a0c0a-1111-4222-8333-444455556666.fbx",
    }),
    filename: z.string().openapi({ example: "model.fbx" }),
    mimeType: z.string().openapi({ example: "application/octet-stream" }),
    sizeBytes: z.number().int().nonnegative().openapi({ example: 4096 }),
    resources: z.array(ManifestAssetResourceSchema).optional().openapi({
      description:
        "モデルが外部texture等を必要とする場合のみ指定する。未指定または空配列なら埋め込みリソースとして扱う。",
    }),
  })
  .openapi("ManifestAsset", {
    description: "manifest 内で assetId が解決された後の asset オブジェクト。",
  });

export type ManifestAsset = z.infer<typeof ManifestAssetSchema>;

const ManifestTextElementSchema = z
  .object({
    type: z.literal("text"),
    id: z.string().uuid(),
    transform: TransformSchema,
    text: z.string(),
  })
  .openapi("ManifestTextElement", {
    description:
      "manifest 内のテキスト要素。WebApp の TextElement よりフィールド数が少ない (MR は表示しか必要としない)。",
  });

const ManifestModelElementSchema = z
  .object({
    type: z.literal("model"),
    id: z.string().uuid(),
    transform: TransformSchema,
    asset: ManifestAssetSchema,
  })
  .openapi("ManifestModelElement", {
    description: "manifest 内のモデル要素。`asset` は解決済み。",
  });

const ManifestImageElementSchema = z
  .object({
    type: z.literal("image"),
    id: z.string().uuid(),
    transform: TransformSchema,
    asset: ManifestAssetSchema,
  })
  .openapi("ManifestImageElement", {
    description: "manifest 内の画像要素。`asset` は解決済み。",
  });

const ManifestShapeElementSchema = z
  .object({
    type: z.literal("shape"),
    id: z.string().uuid(),
    transform: TransformSchema,
    shape: z.enum(["rectangle", "ellipse"]),
    fillColor: z.string(),
    strokeColor: z.string(),
    strokeWidth: z.number(),
  })
  .openapi("ManifestShapeElement", {
    description: "manifest 内の図形要素。",
  });

export const ManifestElementSchema = z
  .discriminatedUnion("type", [
    ManifestTextElementSchema,
    ManifestModelElementSchema,
    ManifestImageElementSchema,
    ManifestShapeElementSchema,
  ])
  .openapi("ManifestElement", {
    description: "manifest 内の要素ユニオン。`type` で分岐する。",
  });

export type ManifestElement = z.infer<typeof ManifestElementSchema>;

export const ManifestSlideSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "s0000000-0000-4000-8000-000000000001" }),
    orderIndex: z.number().int().nonnegative().openapi({ example: 0 }),
    elements: z.array(ManifestElementSchema),
  })
  .openapi("ManifestSlide", {
    description: "manifest 内の 1 スライド。要素が 0 件でも 200 で返される。",
  });

export const GetManifestResponseSchema = z
  .object({
    presentationId: z.string().uuid().openapi({ example: "p0000000-0000-4000-8000-000000000001" }),
    title: z.string().openapi({ example: "Demo" }),
    slides: z.array(ManifestSlideSchema),
    updatedAt: z.string().datetime({ offset: true }).openapi({
      description: "プレゼン本体・slides を含む全更新の最新時刻 (manifest の鮮度判定に使う)。",
      example: "2026-05-19T12:30:00.000Z",
    }),
  })
  .openapi("GetManifestResponse", {
    description:
      "GET /presentations/{id}/manifest のレスポンス。MR (Unity) が消費する統合ビュー。" +
      "model / image 要素は assetId が解決済みの asset オブジェクトに展開される。サムネは含まれない。",
  });

export type GetManifestResponse = z.infer<typeof GetManifestResponseSchema>;
