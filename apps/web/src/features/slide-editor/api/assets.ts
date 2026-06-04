/**
 * アセットアップロード API クライアント。
 *
 * フロー (ADR-0001 の direct-to-storage 方式):
 *   1. POST /assets/init で filename / contentType / sizeBytes を登録し、
 *      Supabase Storage の signed upload URL とサーバ採番の assetId を得る。
 *   2. その uploadUrl にファイル本体を直接 PUT する (Worker を経由しない)。
 *
 * `/assets/init` が assets 表へ行を即時 INSERT するため、以後この assetId を
 * presentation の参照に使えば保存時 (PUT /presentations) の参照検証を通る。
 */

import {
  InitAssetResponseSchema,
  type AllowedAssetMime,
  type InitAssetRequest,
  type InitAssetResponse,
} from "@unframe/contracts/api";
import { apiUrl, parseError } from "./http";

export async function initAsset(input: InitAssetRequest): Promise<InitAssetResponse> {
  const res = await fetch(apiUrl("/assets/init"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw await parseError(res);
  return InitAssetResponseSchema.parse(await res.json());
}

/**
 * Supabase Storage の signed upload URL へファイル本体を直接アップロードする。
 *
 * Supabase storage-js の `uploadToSignedUrl` の挙動に合わせる (ground truth):
 *   - method = PUT
 *   - body = FormData (`cacheControl` フィールド + フィールド名 "" にファイル本体)
 *   - 認証トークンは uploadUrl のクエリ文字列に含まれるため Authorization ヘッダは不要
 *   - content-type は FormData が boundary 付きで自動設定するので手動指定しない
 */
export async function uploadToSignedUrl(uploadUrl: string, file: File): Promise<void> {
  const form = new FormData();
  form.append("cacheControl", "3600");
  form.append("", file);
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "x-upsert": "false" },
    body: form,
  });
  if (!res.ok) throw await parseError(res);
}

export interface UploadedAsset {
  /** サーバ採番のアセット ID。presentation の要素参照 (`assetId`) に使う。 */
  assetId: string;
}

/**
 * ファイルをメタ登録 → 本体アップロードまで通しで行い、サーバ採番の assetId を返す。
 * 呼び出し側が contentType を決める (model/.fbx → application/octet-stream、画像 → file.type)。
 * プレビュー用 blob URL の生成はブラウザ依存の副作用なので呼び出し側の責務とする。
 */
export async function uploadAsset(
  file: File,
  contentType: AllowedAssetMime,
): Promise<UploadedAsset> {
  const { assetId, uploadUrl } = await initAsset({
    filename: file.name,
    contentType,
    sizeBytes: file.size,
  });
  await uploadToSignedUrl(uploadUrl, file);
  return { assetId };
}
