import { EditorTopBar } from "./EditorTopBar";
import { PropertyPanel } from "./PropertyPanel";
import { SceneEditor } from "./SceneEditor";
import { SlideListPanel } from "./SlideListPanel";
import { useCurrentSlide, useEditorStore } from "../store";

export function EditorShell() {
  const slide = useCurrentSlide();
  const mode = useEditorStore((s) => s.mode);
  const selectedId = useEditorStore((s) => s.selectedElementId);

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-100 text-slate-900">
      <EditorTopBar />
      <div className="flex min-h-0 flex-1">
        <aside className="w-56 shrink-0 border-r border-slate-200 bg-white">
          <SlideListPanel />
        </aside>
        <main className="min-w-0 flex-1 bg-slate-100">
          {slide && (
            <div className="flex h-full w-full items-center justify-center p-6">
              <div className="relative h-full w-full max-w-[1600px]">
                <SceneEditor
                  key={`${slide.id}-${mode}`}
                  slide={slide}
                  mode={mode}
                  selectedId={selectedId}
                />
              </div>
            </div>
          )}
        </main>
        <aside className="w-72 shrink-0 border-l border-slate-200 bg-white">
          <PropertyPanel />
        </aside>
      </div>
    </div>
  );
}
