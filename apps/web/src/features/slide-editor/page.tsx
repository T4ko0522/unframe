import { useEffect } from "react";
import { useParams } from "@tanstack/react-router";
import { EditorShell } from "./components/EditorShell";
import { usePresentationQuery } from "./api/usePresentationQuery";
import { editorActions, useEditorStore } from "./store";

/**
 * /editor/$presentationId — GET /presentations/:id をロードしてストアに流し込む。
 * 同じ id で再マウントされても (Strict Mode 含む) 同じ presentation を冪等に反映する。
 */
export default function SlideEditorPage() {
  const { presentationId } = useParams({ from: "/editor/$presentationId" });
  const { data, isLoading, isError, error } = usePresentationQuery(presentationId);
  const loadedId = useEditorStore((s) => s.presentation?.id);

  useEffect(() => {
    if (!data) return;
    if (loadedId === data.id) return;
    editorActions.loadPresentation(data);
  }, [data, loadedId]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center text-sm text-slate-500">
        プレゼンを読み込んでいます…
      </div>
    );
  }
  if (isError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50 p-8 text-center">
        <div className="max-w-md space-y-2 text-sm text-slate-600">
          <h1 className="text-base font-semibold text-slate-800">読み込みに失敗しました</h1>
          <p className="text-xs text-slate-500">
            {error instanceof Error ? error.message : "Unknown error"}
          </p>
        </div>
      </div>
    );
  }
  if (!data || loadedId !== data.id) {
    return (
      <div className="flex h-screen w-screen items-center justify-center text-sm text-slate-500">
        準備中…
      </div>
    );
  }

  return <EditorShell />;
}
