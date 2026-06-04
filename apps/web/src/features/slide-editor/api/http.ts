/**
 * Presentation / asset API 共通の HTTP ユーティリティ。
 *
 * - 実 fetch は `global.fetch` 直接呼び出しで統一する (hono RPC は AppType の推論が深く
 *   テスト時のモックが噛みづらいため)。
 * - エラーは backend の `ErrorResponseSchema` (envelope) を試行解釈し、`ApiError` として投げる。
 */

import { ErrorResponseSchema } from "@unframe/contracts/api";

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

export async function parseError(res: Response): Promise<ApiError> {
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

export function apiUrl(path: string): string {
  // import.meta.env はモジュール初期化時のスナップショットを返すので、テストの `vi.stubEnv`
  // に追従させるため毎回読み出す。末尾の `/` は両端で吸収する。
  const base = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
  return `${base}${path}`;
}
