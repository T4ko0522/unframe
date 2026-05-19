import { editorActions, useEditorStore } from "../store";
import { SlideThumbnail } from "./SlideThumbnail";

export function SlideListPanel() {
  const slides = useEditorStore((s) => s.presentation?.slides ?? []);
  const currentSlideId = useEditorStore((s) => s.currentSlideId);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Slides</span>
        <button
          type="button"
          className="rounded-md border border-slate-200 px-2 py-0.5 text-xs hover:bg-slate-50"
          onClick={() => editorActions.addSlide()}
        >
          + 追加
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <ol className="flex flex-col gap-3">
          {slides.map((slide, idx) => {
            const active = currentSlideId === slide.id;
            return (
              <li key={slide.id} className="group relative">
                <div
                  role="button"
                  tabIndex={0}
                  className={`relative w-full cursor-pointer rounded-md border-2 transition ${
                    active
                      ? "border-sky-500 ring-2 ring-sky-200"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                  onClick={() => editorActions.selectSlide(slide.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      editorActions.selectSlide(slide.id);
                    }
                  }}
                >
                  <div className="absolute -left-1 -top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-[10px] font-semibold text-white shadow">
                    {idx + 1}
                  </div>
                  <SlideThumbnail slide={slide} />
                </div>
                {slides.length > 1 && (
                  <button
                    type="button"
                    title="削除"
                    className="absolute -right-1 -top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] text-slate-500 opacity-0 shadow ring-1 ring-slate-200 transition hover:bg-red-500 hover:text-white group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      editorActions.removeSlide(slide.id);
                    }}
                  >
                    ×
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
