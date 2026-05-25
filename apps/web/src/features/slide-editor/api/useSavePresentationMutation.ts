import { useMutation, useQueryClient } from "@tanstack/react-query";
import { presentationQueryKeys, savePresentation } from "./queries";
import type { Slide } from "../domain/presentation";

interface SaveInput {
  id: string;
  title?: string;
  thumbnailAssetId?: string | null;
  slides: Slide[];
}

/**
 * PUT /presentations/:id (全置換) をラップ。成功後は当該 id の query を invalidate
 * して、`src` 補完済みの最新 response を取り直す。
 */
export function useSavePresentationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveInput) => savePresentation(input),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: presentationQueryKeys.detail(variables.id) });
    },
  });
}
