/**
 * スライドエディタの zustand ストア。
 *
 * - 状態の immutable 更新は immer middleware で行う
 * - SlideMutator は immer draft 上で mutate するインライン実装
 * - 各コマンドは HistoryManager を通じて実行され、Undo/Redo を可能にする
 *
 * 新スキーマでの設計判断:
 *   - `Slide` は `{ id, content }` 構造。`content.elements` / `content.background` / `content.notes` を持つ
 *   - `Slide.orderIndex` は **持たない**。並びは配列順=真理
 *   - 要素の幾何更新は `moveElement` / `resizeElement` / `rotateElement` 専用 action 経由
 *     (transform の部分更新で rotation/scale を失う事故を防ぐ)
 */

import { useMemo } from "react";
import { current, setAutoFreeze } from "immer";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { immer } from "zustand/middleware/immer";

// snapshot (current() の戻り値) を undo 時に再挿入するとき、immer が再度
// produce 内で書き換えるため、グローバルに autoFreeze を切る。
setAutoFreeze(false);

import {
  addElementCommand,
  addSlideCommand,
  moveElementCommand,
  removeElementCommand,
  removeSlideCommand,
  reorderSlidesCommand,
  resizeElementCommand,
  rotateElementCommand,
  type SlideMutator,
  updateElementCommand,
} from "./domain/commands";
import { type Command, HistoryManager } from "./domain/history";
import {
  createId,
  type ElementId,
  type Presentation,
  type Slide,
  type SlideContent,
  type SlideElement,
  type SlideId,
  type Transform,
} from "./domain/presentation";

export type EditorMode = "plane" | "depth";

interface EditorState {
  presentation: Presentation | null;
  currentSlideId: SlideId | null;
  selectedElementId: ElementId | null;
  mode: EditorMode;
  /** UI 用に履歴の世代を観測可能にするためのカウンタ */
  historyVersion: number;
}

const initialState: EditorState = {
  presentation: null,
  currentSlideId: null,
  selectedElementId: null,
  mode: "plane",
  historyVersion: 0,
};

const useStore = create<EditorState>()(immer(() => initialState));

const setState = useStore.setState;
const getState = useStore.getState;

const history = new HistoryManager({ capacity: 200 });

const mutator: SlideMutator = {
  insertElement(slideId, element, atIndex) {
    setState((state) => {
      const slide = state.presentation?.slides.find((s) => s.id === slideId);
      if (!slide) return;
      if (typeof atIndex === "number") slide.content.elements.splice(atIndex, 0, element);
      else slide.content.elements.push(element);
      state.selectedElementId = element.id;
    });
  },
  removeElement(slideId, elementId) {
    let snapshot: { element: SlideElement; index: number } | null = null;
    setState((state) => {
      const slide = state.presentation?.slides.find((s) => s.id === slideId);
      if (!slide) return;
      const index = slide.content.elements.findIndex((e) => e.id === elementId);
      if (index === -1) return;
      const removed = slide.content.elements[index];
      if (!removed) return;
      // current() で draft proxy を確定スナップショットへ変換 (autoFreeze は OFF にしているため writable)
      snapshot = { element: current(removed) as SlideElement, index };
      slide.content.elements.splice(index, 1);
      if (state.selectedElementId === elementId) state.selectedElementId = null;
    });
    return snapshot;
  },
  updateElement(slideId, elementId, patch) {
    let before: SlideElement | null = null;
    setState((state) => {
      const slide = state.presentation?.slides.find((s) => s.id === slideId);
      if (!slide) return;
      const target = slide.content.elements.find((e) => e.id === elementId);
      if (!target) return;
      before = current(target) as SlideElement;
      Object.assign(target, patch);
    });
    return before;
  },
  insertSlide(slide, atIndex) {
    setState((state) => {
      if (!state.presentation) return;
      state.presentation.slides.splice(atIndex, 0, slide);
      state.currentSlideId = slide.id;
    });
  },
  removeSlide(slideId) {
    let snapshot: { slide: Slide; index: number } | null = null;
    setState((state) => {
      if (!state.presentation) return;
      const index = state.presentation.slides.findIndex((s) => s.id === slideId);
      if (index === -1) return;
      const removed = state.presentation.slides[index];
      if (!removed) return;
      snapshot = { slide: current(removed) as Slide, index };
      state.presentation.slides.splice(index, 1);
      if (state.currentSlideId === slideId) {
        const fallback = state.presentation.slides[Math.max(0, index - 1)];
        state.currentSlideId = fallback?.id ?? null;
      }
    });
    return snapshot;
  },
  reorderSlides(orderedIds) {
    let previous: SlideId[] = [];
    setState((state) => {
      if (!state.presentation) return;
      previous = state.presentation.slides.map((s) => s.id);
      const lookup = new Map(state.presentation.slides.map((s) => [s.id, s]));
      state.presentation.slides = orderedIds
        .map((id) => lookup.get(id))
        .filter((s): s is Slide => Boolean(s));
    });
    return previous;
  },
};

function bumpVersion() {
  setState((state) => {
    state.historyVersion += 1;
  });
}

function dispatch(command: Command) {
  history.execute(command);
  bumpVersion();
}

function emptyContent(): SlideContent {
  return { background: "#ffffff", notes: "", elements: [] };
}

export const editorActions = {
  loadPresentation(p: Presentation) {
    setState((state) => {
      state.presentation = p;
      state.currentSlideId = p.slides[0]?.id ?? null;
      state.selectedElementId = null;
    });
    history.clear();
    bumpVersion();
  },
  setMode(next: EditorMode) {
    setState((state) => {
      state.mode = next;
    });
  },
  selectSlide(slideId: SlideId) {
    setState((state) => {
      state.currentSlideId = slideId;
      state.selectedElementId = null;
    });
  },
  selectElement(elementId: ElementId | null) {
    setState((state) => {
      state.selectedElementId = elementId;
    });
  },
  addElement(element: SlideElement) {
    const slideId = getState().currentSlideId;
    if (!slideId) return;
    dispatch(addElementCommand(mutator, slideId, element));
  },
  removeElement(elementId: ElementId) {
    const slideId = getState().currentSlideId;
    if (!slideId) return;
    dispatch(removeElementCommand(mutator, slideId, elementId));
  },
  /**
   * 要素の transform 以外のプロパティを部分更新する。
   * 位置 / 回転 / 拡縮の更新は `moveElement` / `resizeElement` / `rotateElement` を使うこと。
   */
  updateElement(elementId: ElementId, patch: Partial<SlideElement>) {
    const slideId = getState().currentSlideId;
    if (!slideId) return;
    dispatch(updateElementCommand(mutator, slideId, elementId, patch));
  },
  moveElement(elementId: ElementId, position: Partial<Transform["position"]>) {
    const slideId = getState().currentSlideId;
    if (!slideId) return;
    dispatch(moveElementCommand(mutator, slideId, elementId, position));
  },
  resizeElement(elementId: ElementId, scale: Partial<Transform["scale"]>) {
    const slideId = getState().currentSlideId;
    if (!slideId) return;
    dispatch(resizeElementCommand(mutator, slideId, elementId, scale));
  },
  rotateElement(elementId: ElementId, rotation: Partial<Transform["rotation"]>) {
    const slideId = getState().currentSlideId;
    if (!slideId) return;
    dispatch(rotateElementCommand(mutator, slideId, elementId, rotation));
  },
  /** スライドの非要素プロパティ (background / notes) を直接更新する (履歴は積まない) */
  updateSlideMeta(slideId: SlideId, patch: Partial<Pick<SlideContent, "background" | "notes">>) {
    setState((state) => {
      const slide = state.presentation?.slides.find((s) => s.id === slideId);
      if (!slide) return;
      Object.assign(slide.content, patch);
    });
  },
  addSlide() {
    const presentation = getState().presentation;
    if (!presentation) return;
    const slide: Slide = {
      id: createId(),
      content: emptyContent(),
    };
    dispatch(addSlideCommand(mutator, slide, presentation.slides.length));
  },
  removeSlide(slideId: SlideId) {
    const presentation = getState().presentation;
    if (!presentation || presentation.slides.length <= 1) return;
    dispatch(removeSlideCommand(mutator, slideId));
  },
  reorderSlides(orderedIds: SlideId[]) {
    dispatch(reorderSlidesCommand(mutator, orderedIds));
  },
  undo() {
    history.undo();
    bumpVersion();
  },
  redo() {
    history.redo();
    bumpVersion();
  },
};

export const useEditorStore = useStore;

export function useCurrentSlide(): Slide | null {
  return useStore(
    useShallow((state) => {
      if (!state.presentation || !state.currentSlideId) return null;
      return state.presentation.slides.find((s) => s.id === state.currentSlideId) ?? null;
    }),
  );
}

export function useSelectedElement(): SlideElement | null {
  return useStore(
    useShallow((state) => {
      if (!state.presentation || !state.currentSlideId || !state.selectedElementId) return null;
      const slide = state.presentation.slides.find((s) => s.id === state.currentSlideId);
      if (!slide) return null;
      return slide.content.elements.find((e) => e.id === state.selectedElementId) ?? null;
    }),
  );
}

export function useHistoryFlags(): { canUndo: boolean; canRedo: boolean } {
  const version = useStore((s) => s.historyVersion);
  return useMemo(() => ({ canUndo: history.canUndo(), canRedo: history.canRedo() }), [version]);
}

/** テスト用に history を直接参照する経路 (本番コードからは使わない) */
export const __testing__ = { history, mutator };
