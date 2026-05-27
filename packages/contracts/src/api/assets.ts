import { z } from "zod";
import "./_openapi-init";

export const ALLOWED_ASSET_MIME_TYPES = [
  "application/octet-stream",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const AllowedAssetMimeSchema = z.enum(ALLOWED_ASSET_MIME_TYPES).openapi("AllowedAssetMime", {
  description:
    "アップロード可能な Content-Type。`application/octet-stream` は .fbx 専用 " +
    "(ファイル名末尾が .fbx の場合のみ許可)。",
  example: "image/png",
});

export type AllowedAssetMime = z.infer<typeof AllowedAssetMimeSchema>;

export const MAX_ASSET_SIZE_BYTES = 50 * 1024 * 1024;

export const StorageKeySchema = z
  .string()
  .regex(/^assets\/[0-9a-f-]{36}\.[a-z0-9]+$/, "storageKey must match assets/<uuid>.<ext>")
  .openapi("StorageKey", {
    description: "Supabase Storage 内のオブジェクトキー。常に `assets/<uuid>.<ext>` の形式。",
    example: "assets/3f8a0c0a-1111-4222-8333-444455556666.png",
  });

export const InitAssetRequestSchema = z
  .object({
    filename: z.string().min(1).max(255).openapi({
      description: "クライアント側の元ファイル名。サーバはこの値で保管しない (storageKey を採番)。",
      example: "thumb.png",
    }),
    contentType: AllowedAssetMimeSchema,
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(MAX_ASSET_SIZE_BYTES, `sizeBytes must be <= ${MAX_ASSET_SIZE_BYTES}`)
      .openapi({
        description: `ファイルサイズ (バイト)。上限は ${MAX_ASSET_SIZE_BYTES} bytes (50MB)。`,
        example: 2048,
      }),
  })
  .openapi("InitAssetRequest", {
    description: "POST /assets/init のリクエスト body。",
    example: {
      filename: "model.fbx",
      contentType: "application/octet-stream",
      sizeBytes: 4096,
    },
  });

export type InitAssetRequest = z.infer<typeof InitAssetRequestSchema>;

export const InitAssetResponseSchema = z
  .object({
    assetId: z.string().uuid().openapi({
      description: "発行されたアセット ID。以後 presentation の参照 (`assetId`) で使う。",
      example: "3f8a0c0a-1111-4222-8333-444455556666",
    }),
    uploadUrl: z
      .string()
      .url()
      .openapi({
        description:
          "Supabase Storage への signed upload URL。クライアントはこの URL に対して " +
          "Worker を経由せず直接 PUT する。",
        example:
          "https://placeholder.supabase.co/storage/v1/upload/sign/assets/3f8a0c0a-1111-4222-8333-444455556666.fbx?token=...",
      }),
    expiresAt: z.string().datetime({ offset: true }).openapi({
      description: "uploadUrl の有効期限 (ISO 8601 / UTC)。",
      example: "2026-05-19T13:00:00.000Z",
    }),
    storageKey: StorageKeySchema,
  })
  .openapi("InitAssetResponse", {
    description: "POST /assets/init の 201 レスポンス。",
  });

export type InitAssetResponse = z.infer<typeof InitAssetResponseSchema>;
