import { useMutation } from "@tanstack/react-query";
import { createPresentation } from "./queries";

/**
 * POST /presentations をラップ。`slides` 省略でサーバが空 1 枚を自動生成するので、
 * web 側からは title のみ (+ optional thumbnailAssetId) で投げて、返ってきた id を
 * `onCreated` で受け取って navigate する。
 *
 * `onCreated` は **useMutation の hook-level onSuccess** に直結する。`mutate(input,
 * { onSuccess })` の per-call コールバックは StrictMode の dev fake-unmount で drop
 * されるため、navigate のような副作用は hook-level に置く必要がある。
 */
export function useCreatePresentationMutation(opts: { onCreated?: (id: string) => void } = {}) {
  return useMutation({
    mutationFn: (input: { title: string; thumbnailAssetId?: string }) => createPresentation(input),
    onSuccess: ({ id }) => opts.onCreated?.(id),
  });
}
