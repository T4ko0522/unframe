import { useEffect, useMemo, useRef, useState } from "react";
import { editorActions } from "../store";
import { SLIDE_HEIGHT, SLIDE_WIDTH, type SlideElement } from "../domain/presentation";
import type { Slide } from "../domain/presentation";
import { PlaneElement } from "./PlaneElement";

interface Props {
  slide: Slide;
}

export function PlaneEditor({ slide }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(node);
    const rect = node.getBoundingClientRect();
    setSize({ w: rect.width, h: rect.height });
    return () => observer.disconnect();
  }, []);

  const scale = useMemo(() => {
    if (!size.w || !size.h) return 1;
    return Math.min(size.w / SLIDE_WIDTH, size.h / SLIDE_HEIGHT);
  }, [size.w, size.h]);

  // Z 値が大きい (= 手前) ほど後で描画 / model は常に最前面
  const sortedElements = useMemo<SlideElement[]>(() => {
    return [...slide.content.elements].sort((a, b) => {
      if (a.type === "model" && b.type !== "model") return 1;
      if (a.type !== "model" && b.type === "model") return -1;
      return a.transform.position.z - b.transform.position.z;
    });
  }, [slide.content.elements]);

  function clearSelection() {
    editorActions.selectElement(null);
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden"
      onWheel={(e) => {
        if (e.ctrlKey) e.preventDefault();
      }}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="relative shadow-2xl ring-1 ring-slate-300"
          style={{
            width: `${SLIDE_WIDTH * scale}px`,
            height: `${SLIDE_HEIGHT * scale}px`,
            background: slide.content.background,
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) clearSelection();
          }}
        >
          {sortedElements.map((el) => (
            <PlaneElement key={el.id} element={el} scale={scale} />
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute left-4 top-4 rounded-md bg-white/90 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
        平面編集 (X, Y, 幅, 高さ, 回転)
      </div>
      <div className="pointer-events-none absolute right-4 top-4 rounded-md bg-white/80 px-3 py-1 text-xs text-slate-500 shadow-sm">
        Z 軸は 3D 編集モードで調整
      </div>
    </div>
  );
}
