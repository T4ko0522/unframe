import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useCreatePresentationMutation } from "./api/useCreatePresentationMutation";

/**
 * /editor/new — マウント時に POST /presentations を 1 回だけ投げ、返ってきた id で
 * /editor/:presentationId へ replace 遷移する。サーバが空 1 枚スライドを自動生成する
 * (handover §4.3) ので、web からは title だけ送れば編集状態に入れる。
 */
export default function NewPresentationPage() {
  const navigate = useNavigate();
  const mutation = useCreatePresentationMutation();
  const triggered = useRef(false);

  useEffect(() => {
    // StrictMode で useEffect が二度走るため、createPresentation を多重発火させないガード
    if (triggered.current) return;
    triggered.current = true;
    mutation.mutate(
      { title: "Untitled" },
      {
        onSuccess: ({ id }) => {
          navigate({
            to: "/editor/$presentationId",
            params: { presentationId: id },
            replace: true,
          });
        },
      },
    );
    // mount 時 1 回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (mutation.isError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50 p-8 text-center">
        <div className="max-w-md space-y-3 text-sm text-slate-600">
          <h1 className="text-base font-semibold text-slate-800">
            新規プレゼンの作成に失敗しました
          </h1>
          <p className="text-xs text-slate-500">
            {mutation.error instanceof Error ? mutation.error.message : "Unknown error"}
          </p>
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs hover:bg-slate-100"
            onClick={() => {
              triggered.current = false;
              mutation.reset();
              // 次の effect で再試行されるよう state を進める。明示再呼び出しでも良いが、
              // mutate を直接呼ぶ方が確実。
              mutation.mutate(
                { title: "Untitled" },
                {
                  onSuccess: ({ id }) => {
                    navigate({
                      to: "/editor/$presentationId",
                      params: { presentationId: id },
                      replace: true,
                    });
                  },
                },
              );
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
      新規プレゼンを作成しています…
    </div>
  );
}
