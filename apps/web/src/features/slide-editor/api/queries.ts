/**
 * Presentation API クライアント (薄いラッパ)
 *
 * - hono RPC の `api` を使うと AppType の推論が深く、テスト時のモックが噛みづらいので、
 *   実 fetch は `global.fetch` 直接呼び出しで統一する。
 * - レスポンスは contracts の Zod スキーマで **必ず** パースし、web ドメインへ詰め替える。
 * - エラーは backend の `ErrorResponseSchema` (envelope) を試行解釈し、`ApiError` として投げる。
 */

import {
  ErrorResponseSchema,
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

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string | undefined,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return new ApiError(`Request failed: ${res.status} ${res.statusText}`, res.status, undefined);
  }
  const parsed = ErrorResponseSchema.safeParse(body);
  if (parsed.success) {
    return new ApiError(parsed.data.error.message, res.status, parsed.data.error.code);
  }
  return new ApiError(`Request failed: ${res.status} ${res.statusText}`, res.status, undefined);
}

function url(path: string): string {
  // import.meta.env はモジュール初期化時のスナップショットを返すので、テストの `vi.stubEnv`
  // に追従させるため毎回読み出す。末尾の `/` は両端で吸収する。
  const base = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
  return `${base}${path}`;
}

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
 * 新規プレゼンを作成する。slides を省略するとサーバが空 1 枚を自動生成する
 * (handover §4.3 / backend: `slides` 省略 → orderIndex=0 の空 content を 1 枚生成)。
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
