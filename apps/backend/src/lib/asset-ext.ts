import type { AllowedAssetMime } from "@unframe/contracts/api";

const MIME_TO_EXT: Record<AllowedAssetMime, string> = {
  "application/octet-stream": "fbx",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/**
 * (contentType, filename) のペアから storageKey に使う拡張子を返す。
 * 受理不可な組み合わせなら null。
 *
 * application/octet-stream はファイル名末尾が `.fbx` のときのみ許可する。
 * このバイナリ MIME には標準的な拡張子がなく、MVP では .fbx しかバイナリ
 * アップロードを受け付けないため (ADR-0001 → Negative)。
 */
export function deriveStorageExtension(
  contentType: AllowedAssetMime,
  filename: string,
): string | null {
  if (contentType === "application/octet-stream") {
    if (!filename.toLowerCase().endsWith(".fbx")) return null;
    return "fbx";
  }
  return MIME_TO_EXT[contentType] ?? null;
}
