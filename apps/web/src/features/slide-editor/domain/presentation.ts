/**
 * プレゼンテーション / スライド / 要素のドメイン型
 *
 * 設計方針:
 *   - 要素・content スキーマは @unframe/contracts/api を **正本**として re-export し、
 *     web ドメインから直接使う (mapper 最薄 / handover §4 と整合)。
 *   - `Slide` (web 内部) は `orderIndex` を **持たない**。スライドの並びは配列順そのもの
 *     が真理。PUT は配列順をそのまま投げ、サーバが 0..N-1 で再採番する。
 *   - `Presentation` (web 内部) は `createdAt` / `updatedAt` を保持しない。mutation 後に
 *     query を invalidate して再取得することで自然に取れる。
 *   - 要素の幾何は `Transform = { position, rotation, scale }` (Vec3) で表現。`scale` は
 *     base=1 の **絶対 px** (handover §3)。`rotation.z` が平面 Z 軸回転、`rotation.x/y`
 *     は 3D モデルでだけ意味を持つ。
 */

import type {
  ImageElement,
  ModelElement,
  Presentation as ContractsPresentation,
  PresentationSummary,
  ShapeElement,
  SlideContent,
  SlideElement,
  StoredSlideContent,
  StoredSlideElement,
  TextElement,
  Transform,
} from "@unframe/contracts/api";

export type {
  ContractsPresentation,
  ImageElement,
  ModelElement,
  PresentationSummary,
  ShapeElement,
  SlideContent,
  SlideElement,
  StoredSlideContent,
  StoredSlideElement,
  TextElement,
  Transform,
};

export type ElementId = string;
export type SlideId = string;
export type AssetId = string;

/** web ストア内部のスライド表現。orderIndex は持たない (配列順=真理) */
export interface Slide {
  id: SlideId;
  content: SlideContent;
}

/** web ストア内部のプレゼンテーション表現。createdAt / updatedAt は保持しない */
export interface Presentation {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  slides: Slide[];
}

export const SLIDE_WIDTH = 1280;
export const SLIDE_HEIGHT = 720;
export const Z_RANGE = { min: -500, max: 500 } as const;

/** UUID v4 (crypto.randomUUID) を返す。要素 ID / スライド ID 共通。 */
export function createId(): string {
  return crypto.randomUUID();
}

/** 既定 transform (position = 原点, rotation = 0, scale = 1) を返す */
export function identityTransform(): Transform {
  return {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
  };
}

/**
 * 要素の `transform` を **部分更新**するヘルパ。
 * 浅い patch では undefined フィールドが落ちて rotation / scale を失うため、深いマージを行う。
 */
export function mergeTransform(
  base: Transform,
  patch: {
    position?: Partial<Transform["position"]>;
    rotation?: Partial<Transform["rotation"]>;
    scale?: Partial<Transform["scale"]>;
  },
): Transform {
  return {
    position: { ...base.position, ...(patch.position ?? {}) },
    rotation: { ...base.rotation, ...(patch.rotation ?? {}) },
    scale: { ...base.scale, ...(patch.scale ?? {}) },
  };
}

/**
 * Response の `Presentation` を web ストア内部の `Presentation` に詰め替える。
 * mapper としてやることは「orderIndex 昇順に並べてから捨てる」「createdAt/updatedAt を落とす」だけ。
 */
export function fromContractsPresentation(p: ContractsPresentation): Presentation {
  return {
    id: p.id,
    title: p.title,
    thumbnailUrl: p.thumbnailUrl,
    slides: p.slides
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((s) => ({ id: s.id, content: s.content })),
  };
}

/**
 * web ストアの slides を PUT 用ペイロード形に変換する。
 * image / model の `src` は read-only なので Stored 系に落とすため剥がす。
 * それ以外は identity。
 */
export function toStoredSlides(slides: Slide[]): { content: StoredSlideContent }[] {
  return slides.map((s) => ({ content: toStoredContent(s.content) }));
}

export function toStoredContent(c: SlideContent): StoredSlideContent {
  return {
    background: c.background,
    notes: c.notes,
    elements: c.elements.map(toStoredElement),
  };
}

export function toStoredElement(el: SlideElement): StoredSlideElement {
  if (el.type === "image") {
    const { src: _src, ...rest } = el;
    return rest;
  }
  if (el.type === "model") {
    const { src: _src, ...rest } = el;
    return rest;
  }
  return el;
}
