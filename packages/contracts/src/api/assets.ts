import { z } from "zod";

export const ALLOWED_ASSET_MIME_TYPES = [
  "application/octet-stream",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const AllowedAssetMimeSchema = z.enum(ALLOWED_ASSET_MIME_TYPES);

export type AllowedAssetMime = z.infer<typeof AllowedAssetMimeSchema>;

export const MAX_ASSET_SIZE_BYTES = 50 * 1024 * 1024;

export const StorageKeySchema = z
  .string()
  .regex(/^assets\/[0-9a-f-]{36}\.[a-z0-9]+$/, "storageKey must match assets/<uuid>.<ext>");

export const InitAssetRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  contentType: AllowedAssetMimeSchema,
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_ASSET_SIZE_BYTES, `sizeBytes must be <= ${MAX_ASSET_SIZE_BYTES}`),
});

export type InitAssetRequest = z.infer<typeof InitAssetRequestSchema>;

export const InitAssetResponseSchema = z.object({
  assetId: z.string().uuid(),
  uploadUrl: z.string().url(),
  expiresAt: z.string().datetime({ offset: true }),
  storageKey: StorageKeySchema,
});

export type InitAssetResponse = z.infer<typeof InitAssetResponseSchema>;
