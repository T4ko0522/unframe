import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import {
  ALLOWED_ASSET_MIME_TYPES,
  type AllowedAssetMime,
  ErrorResponseSchema,
  InitAssetRequestSchema,
  InitAssetResponseSchema,
  MAX_ASSET_SIZE_BYTES,
} from "@unframe/contracts/api";
import { assets } from "@unframe/contracts/db";
import type { AppEnv } from "../types";
import { ApiError } from "../lib/errors";
import { deriveStorageExtension } from "../lib/asset-ext";

const initAssetRoute = createRoute({
  method: "post",
  path: "/assets/init",
  tags: ["assets"],
  summary: "Init an asset upload (signed URL)",
  description:
    "アセットのメタを受け取り、Supabase Storage への signed upload URL を返す。" +
    "クライアントは返された uploadUrl に対して PUT でファイル本体を直接アップロードする。",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: z.unknown() } },
    },
  },
  responses: {
    201: {
      description: "アップロード初期化成功",
      content: { "application/json": { schema: InitAssetResponseSchema } },
    },
    400: {
      description: "バリデーションエラー",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
    413: {
      description: "ファイルサイズ超過",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
    415: {
      description: "未対応の Content-Type",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
  },
});

/**
 * Zod の full parse の前に body を覗き見し、特定の失敗を 413 / 415 に
 * マップする (一律 400 ではなく ADR-0001 のステータスコード規約に合わせる)。
 */
function sniffAssetError(raw: unknown): void {
  if (typeof raw !== "object" || raw === null) return;
  const rec = raw as Record<string, unknown>;
  const ct = rec["contentType"];
  if (typeof ct === "string" && !(ALLOWED_ASSET_MIME_TYPES as readonly string[]).includes(ct)) {
    throw new ApiError("unsupported_media_type", `Content type "${ct}" is not allowed`);
  }
  const sb = rec["sizeBytes"];
  if (typeof sb === "number" && Number.isFinite(sb) && sb > MAX_ASSET_SIZE_BYTES) {
    throw new ApiError(
      "payload_too_large",
      `sizeBytes ${sb} exceeds the ${MAX_ASSET_SIZE_BYTES} byte limit`,
    );
  }
}

export const assetsApp = new OpenAPIHono<AppEnv>().openapi(initAssetRoute, async (c) => {
  const raw = await c.req.json().catch(() => null);
  if (raw === null) {
    throw new ApiError("validation_error", "Request body must be JSON");
  }
  sniffAssetError(raw);

  const parsed = InitAssetRequestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError("validation_error", "Invalid /assets/init body", parsed.error.issues);
  }

  const ext = deriveStorageExtension(
    parsed.data.contentType as AllowedAssetMime,
    parsed.data.filename,
  );
  if (!ext) {
    throw new ApiError(
      "unsupported_media_type",
      `Content type "${parsed.data.contentType}" is not allowed for filename "${parsed.data.filename}"`,
    );
  }

  const assetId = crypto.randomUUID();
  const storageKey = `assets/${assetId}.${ext}`;

  const db = c.get("db");
  const storage = c.get("storage");

  await db.insert(assets).values({
    id: assetId,
    filename: parsed.data.filename,
    mimeType: parsed.data.contentType,
    sizeBytes: parsed.data.sizeBytes,
    storageKey,
  });

  const { uploadUrl, expiresAt } = await storage.createSignedUploadUrl({
    storageKey,
    contentType: parsed.data.contentType,
  });

  return c.json({ assetId, uploadUrl, expiresAt, storageKey }, 201);
});
