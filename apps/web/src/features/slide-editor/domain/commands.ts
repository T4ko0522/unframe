/**
 * スライド要素 / スライドに対する具体コマンド
 *
 * すべてのコマンドは `SlideMutator` を経由して状態を変更する。これによりストアの実装と
 * `HistoryManager` を疎結合に保ち、Undo/Redo を実現する。
 *
 * 新スキーマ (transform: Vec3) に合わせて、要素の幾何更新は次の 3 つの専用コマンドに分けた。
 *   - moveElementCommand:   transform.position を partial 更新
 *   - resizeElementCommand: transform.scale    を partial 更新
 *   - rotateElementCommand: transform.rotation を partial 更新
 * これらは前の transform を取得して深くマージするので、呼び出し側が rotation/scale を
 * 書き忘れて失う事故を防ぐ。
 * transform 以外の属性 (text / fontSize / fillColor / assetId 等) は
 * `updateElementCommand` の shallow patch 経路を使う。
 */

import type { Command } from "./history";
import {
  type ElementId,
  type Slide,
  type SlideElement,
  type SlideId,
  type Transform,
  mergeTransform,
} from "./presentation";

export interface SlideMutator {
  insertElement(slideId: SlideId, element: SlideElement, atIndex?: number): void;
  removeElement(
    slideId: SlideId,
    elementId: ElementId,
  ): { element: SlideElement; index: number } | null;
  /**
   * 浅い merge で要素を部分更新する。`transform` を含めても良いが、その場合は
   * `transform` 全体を呼び出し側で組み立てる必要がある。位置 / 回転 / 拡縮の
   * 部分更新は `move/resize/rotate` 系コマンドを使うこと。
   * 戻り値は patch 適用前のスナップショット (Undo 用)。
   */
  updateElement(
    slideId: SlideId,
    elementId: ElementId,
    patch: Partial<SlideElement>,
  ): SlideElement | null;
  insertSlide(slide: Slide, atIndex: number): void;
  removeSlide(slideId: SlideId): { slide: Slide; index: number } | null;
  reorderSlides(orderedIds: SlideId[]): SlideId[];
}

export function addElementCommand(
  mutator: SlideMutator,
  slideId: SlideId,
  element: SlideElement,
): Command {
  return {
    label: `add ${element.type}`,
    execute: () => mutator.insertElement(slideId, element),
    undo: () => {
      mutator.removeElement(slideId, element.id);
    },
  };
}

export function removeElementCommand(
  mutator: SlideMutator,
  slideId: SlideId,
  elementId: ElementId,
): Command {
  let snapshot: { element: SlideElement; index: number } | null = null;
  return {
    label: "remove element",
    execute: () => {
      snapshot = mutator.removeElement(slideId, elementId);
    },
    undo: () => {
      if (snapshot) mutator.insertElement(slideId, snapshot.element, snapshot.index);
    },
  };
}

/**
 * 要素の transform 以外のプロパティを shallow merge で更新する汎用コマンド。
 * UI 側からは `editorActions.updateElement(id, { text: "x" })` のように使う。
 */
export function updateElementCommand<T extends SlideElement>(
  mutator: SlideMutator,
  slideId: SlideId,
  elementId: ElementId,
  patch: Partial<T>,
): Command {
  let previous: Partial<SlideElement> | null = null;
  return {
    label: "update element",
    execute: () => {
      const before = mutator.updateElement(slideId, elementId, patch as Partial<SlideElement>);
      if (before && previous === null) {
        previous = pickKeys(before, Object.keys(patch) as (keyof SlideElement)[]);
      }
    },
    undo: () => {
      if (previous) mutator.updateElement(slideId, elementId, previous);
    },
  };
}

function transformCommand(
  mutator: SlideMutator,
  slideId: SlideId,
  elementId: ElementId,
  label: string,
  build: (current: Transform) => Transform,
): Command {
  let previous: Transform | null = null;
  return {
    label,
    execute: () => {
      // 空 patch を投げてスナップショットだけ取り、build() で次の transform を組み立てる
      const before = mutator.updateElement(slideId, elementId, {});
      if (!before) return;
      if (previous === null) previous = before.transform;
      const next = build(before.transform);
      mutator.updateElement(slideId, elementId, { transform: next } as Partial<SlideElement>);
    },
    undo: () => {
      if (previous) {
        mutator.updateElement(slideId, elementId, { transform: previous } as Partial<SlideElement>);
      }
    },
  };
}

export function moveElementCommand(
  mutator: SlideMutator,
  slideId: SlideId,
  elementId: ElementId,
  position: Partial<Transform["position"]>,
): Command {
  return transformCommand(mutator, slideId, elementId, "move element", (current) =>
    mergeTransform(current, { position }),
  );
}

export function resizeElementCommand(
  mutator: SlideMutator,
  slideId: SlideId,
  elementId: ElementId,
  scale: Partial<Transform["scale"]>,
): Command {
  return transformCommand(mutator, slideId, elementId, "resize element", (current) =>
    mergeTransform(current, { scale }),
  );
}

export function rotateElementCommand(
  mutator: SlideMutator,
  slideId: SlideId,
  elementId: ElementId,
  rotation: Partial<Transform["rotation"]>,
): Command {
  return transformCommand(mutator, slideId, elementId, "rotate element", (current) =>
    mergeTransform(current, { rotation }),
  );
}

export function addSlideCommand(mutator: SlideMutator, slide: Slide, atIndex: number): Command {
  return {
    label: "add slide",
    execute: () => mutator.insertSlide(slide, atIndex),
    undo: () => {
      mutator.removeSlide(slide.id);
    },
  };
}

export function removeSlideCommand(mutator: SlideMutator, slideId: SlideId): Command {
  let snapshot: { slide: Slide; index: number } | null = null;
  return {
    label: "remove slide",
    execute: () => {
      snapshot = mutator.removeSlide(slideId);
    },
    undo: () => {
      if (snapshot) mutator.insertSlide(snapshot.slide, snapshot.index);
    },
  };
}

export function reorderSlidesCommand(mutator: SlideMutator, orderedIds: SlideId[]): Command {
  let previousOrder: SlideId[] = [];
  return {
    label: "reorder slides",
    execute: () => {
      previousOrder = mutator.reorderSlides(orderedIds);
    },
    undo: () => {
      mutator.reorderSlides(previousOrder);
    },
  };
}

function pickKeys<T extends object>(source: T, keys: (keyof T)[]): Partial<T> {
  const result: Partial<T> = {};
  for (const key of keys) {
    if (key in source) result[key] = source[key];
  }
  return result;
}
