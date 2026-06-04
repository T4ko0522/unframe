/**
 * Presentation API クライアント (薄いラッパ)
 *
 * - hono RPC の `api` を使うと AppType の推論が深く、テスト時のモックが噛みづらいので、
 *   実 fetch は `global.fetch` 直接呼び出しで統一する。
 * - レスポンスは contracts の Zod スキーマで **必ず** パースし、web ドメインへ詰め替える。
 * - 共通の HTTP ユーティリティ (`apiUrl` / `parseError` / `ApiError`) は `./http` に集約。
 */

import {
  PresentationCreatedResponseSchema,
  PresentationSchema,
  type CreatePresentationRequest,
  type UpdatePresentationRequest,
} from "@unframe/contracts/api";
import {
  fromContractsPresentation,
  toStoredSlides,
  type Presentation,
  type Slide,
} from "../domain/presentation";
import { apiUrl as url, parseError } from "./http";

export async function fetchPresentation(id: string): Promise<Presentation> {
  const res = await fetch(url(`/presentations/${id}`), {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw await parseError(res);
  const parsed = PresentationSchema.parse(await res.json());
  return fromContractsPresentation(parsed);
}

/**
 * プレゼンを作成する。現状サーバは 1 つだけ保持するため、既存がある場合はその id が返る。
 * slides を省略すると、新規作成時のみサーバが空 1 枚を自動生成する。
 */
export async function createPresentation(input: {
  title: string;
  thumbnailAssetId?: string;
}): Promise<{ id: string }> {
  const body: CreatePresentationRequest = { title: input.title };
  if (input.thumbnailAssetId !== undefined) body.thumbnailAssetId = input.thumbnailAssetId;
  const res = await fetch(url(`/presentations`), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await parseError(res);
  return PresentationCreatedResponseSchema.parse(await res.json());
}

/**
 * 既存プレゼンの全置換更新。`slides` を渡すと配列丸ごと差し替えになる。
 * `src` は read-only なので web 側で剥がしてから送る (toStoredSlides)。
 */
export async function savePresentation(input: {
  id: string;
  title?: string;
  thumbnailAssetId?: string | null;
  slides: Slide[];
}): Promise<Presentation> {
  const body: UpdatePresentationRequest = {
    slides: toStoredSlides(input.slides),
  };
  if (input.title !== undefined) body.title = input.title;
  if (input.thumbnailAssetId !== undefined) body.thumbnailAssetId = input.thumbnailAssetId;

  const res = await fetch(url(`/presentations/${input.id}`), {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await parseError(res);
  const parsed = PresentationSchema.parse(await res.json());
  return fromContractsPresentation(parsed);
}

export const presentationQueryKeys = {
  detail: (id: string) => ["presentation", id] as const,
};
