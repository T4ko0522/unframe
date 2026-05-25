import { useMutation } from "@tanstack/react-query";
import { createPresentation } from "./queries";

/**
 * POST /presentations をラップ。`slides` 省略でサーバが空 1 枚を自動生成するので、
 * web 側からは title のみ (+ optional thumbnailAssetId) で投げて、返ってきた id で navigate する。
 */
export function useCreatePresentationMutation() {
  return useMutation({
    mutationFn: (input: { title: string; thumbnailAssetId?: string }) =>
      createPresentation(input),
  });
}
