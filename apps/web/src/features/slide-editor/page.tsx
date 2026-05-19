import { useEffect } from "react";
import { EditorShell } from "./components/EditorShell";
import { createDemoPresentation } from "./domain/demo";
import { editorActions, useEditorStore } from "./store";

export default function SlideEditorPage() {
  const ready = useEditorStore((s) => Boolean(s.presentation));

  useEffect(() => {
    if (!useEditorStore.getState().presentation) {
      editorActions.loadPresentation(createDemoPresentation());
    }
  }, []);

  if (!ready) {
    return (
      <div className="flex h-screen w-screen items-center justify-center text-sm text-slate-500">
        Loading editor…
      </div>
    );
  }

  return <EditorShell />;
}
