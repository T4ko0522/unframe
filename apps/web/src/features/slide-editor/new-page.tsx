import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useCreatePresentationMutation } from "./api/useCreatePresentationMutation";

/**
 * /editor/new — マウント時に POST /presentations を 1 回だけ投げ、返ってきた id で
 * /editor/:presentationId へ replace 遷移する。サーバは現状 1 つだけ許可しているので、
 * 既存プレゼンがある場合はその id が返る。
 *
 * 実装ノート: React 18+ の StrictMode (dev) では mount→fake-unmount→remount が起きる。
 * このとき `mutate(input, { onSuccess })` の per-call コールバックは捨てられ、navigate が
 * 発火しない。そのため遷移は **hook-level** の onSuccess (useCreatePresentationMutation
 * のオプションで指定) でやる。triggered ref は restored across the strict-mode cycle で
 * 二重 mutate を防ぐ。
 */
export default function NewPresentationPage() {
  const navigate = useNavigate();
  const triggered = useRef(false);
  const mutation = useCreatePresentationMutation({
    onCreated: (id) => {
      navigate({
        to: "/editor/$presentationId",
        params: { presentationId: id },
        replace: true,
      });
    },
  });

  useEffect(() => {
    if (triggered.current) return;
    triggered.current = true;
    mutation.mutate({ title: "Untitled" });
    // mount 時 1 回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (mutation.isError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50 p-8 text-center">
        <div className="max-w-md space-y-3 text-sm text-slate-600">
          <h1 className="text-base font-semibold text-slate-800">
            プレゼンの準備に失敗しました
          </h1>
          <p className="text-xs text-slate-500">
            {mutation.error instanceof Error ? mutation.error.message : "Unknown error"}
          </p>
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs hover:bg-slate-100"
            onClick={() => {
              triggered.current = true; // 再試行 mutate も多重発火させない
              mutation.reset();
              mutation.mutate({ title: "Untitled" });
            }}
          >
            再試行
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center text-sm text-slate-500">
      プレゼンを準備しています…
    </div>
  );
}
