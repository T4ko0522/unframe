import { useQuery } from "@tanstack/react-query";
import { fetchPresentation, presentationQueryKeys } from "./queries";

/**
 * GET /presentations/:id をラップする React Query hook。
 * id が undefined のときは fetch を起動せず idle 状態にする (router 未マウント時の保険)。
 */
export function usePresentationQuery(id: string | undefined) {
  return useQuery({
    queryKey: id ? presentationQueryKeys.detail(id) : ["presentation", "(none)"],
    enabled: Boolean(id),
    queryFn: () => {
      if (!id) throw new Error("presentation id is required");
      return fetchPresentation(id);
    },
  });
}
