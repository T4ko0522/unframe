/**
 * editor store のスモークテスト。Undo/Redo パスがストア統合後も動くことを確認する。
 * demo データは廃止したので fixture は inline で組む (handover §6 #6 の対応)。
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  createId,
  identityTransform,
  type Presentation,
  type Slide,
  type TextElement,
} from "./domain/presentation";
import { editorActions, useEditorStore } from "./store";

function makeText(overrides: Partial<TextElement> = {}): TextElement {
  return {
    id: createId(),
    type: "text",
    transform: identityTransform(),
    text: "hi",
    fontSize: 18,
    fontColor: "#000000",
    fontFamily: "sans-serif",
    fontWeight: "normal",
    textAlign: "left",
    ...overrides,
  };
}

function makeSlide(): Slide {
  return {
    id: createId(),
    content: { background: "#ffffff", notes: "", elements: [] },
  };
}

function makePresentation(): Presentation {
  return {
    id: createId(),
    title: "Smoke",
    thumbnailUrl: null,
    slides: [makeSlide()],
  };
}

describe("editor store", () => {
  beforeEach(() => {
    editorActions.loadPresentation(makePresentation());
  });

  it("addElement → selectedElement に反映される", () => {
    const el = makeText();
    editorActions.addElement(el);
    const slide = useEditorStore.getState().presentation?.slides[0];
    expect(slide?.content.elements.some((e) => e.id === el.id)).toBe(true);
    expect(useEditorStore.getState().selectedElementId).toBe(el.id);
  });

  it("moveElement + undo で position が元に戻る", () => {
    const el = makeText();
    editorActions.addElement(el);

    editorActions.moveElement(el.id, { x: 999 });
    const after = useEditorStore
      .getState()
      .presentation?.slides[0]?.content.elements.find((e) => e.id === el.id);
    expect(after?.transform.position.x).toBe(999);
    expect(after?.transform.position.y).toBe(0);

    editorActions.undo();
    const reverted = useEditorStore
      .getState()
      .presentation?.slides[0]?.content.elements.find((e) => e.id === el.id);
    expect(reverted?.transform.position.x).toBe(0);
  });

  it("updateElement で transform 以外のフィールドを更新できる", () => {
    const el = makeText({ text: "before" });
    editorActions.addElement(el);

    editorActions.updateElement(el.id, { text: "after" } as Partial<TextElement>);
    const after = useEditorStore
      .getState()
      .presentation?.slides[0]?.content.elements.find((e) => e.id === el.id) as
      | TextElement
      | undefined;
    expect(after?.text).toBe("after");

    editorActions.undo();
    const reverted = useEditorStore
      .getState()
      .presentation?.slides[0]?.content.elements.find((e) => e.id === el.id) as
      | TextElement
      | undefined;
    expect(reverted?.text).toBe("before");
  });

  it("addSlide → removeSlide → undo でスライド数が復元する", () => {
    const before = useEditorStore.getState().presentation?.slides.length ?? 0;
    editorActions.addSlide();
    expect(useEditorStore.getState().presentation?.slides.length).toBe(before + 1);

    const target = useEditorStore.getState().currentSlideId;
    if (!target) throw new Error("missing current slide id after add");
    editorActions.removeSlide(target);
    expect(useEditorStore.getState().presentation?.slides.length).toBe(before);

    editorActions.undo();
    expect(useEditorStore.getState().presentation?.slides.length).toBe(before + 1);
  });

  it("reorderSlides で配列順が真理として扱われる", () => {
    editorActions.addSlide();
    editorActions.addSlide();
    const ids = useEditorStore.getState().presentation?.slides.map((s) => s.id) ?? [];
    expect(ids).toHaveLength(3);

    const reversed = [...ids].reverse();
    editorActions.reorderSlides(reversed);
    expect(useEditorStore.getState().presentation?.slides.map((s) => s.id)).toEqual(reversed);

    editorActions.undo();
    expect(useEditorStore.getState().presentation?.slides.map((s) => s.id)).toEqual(ids);
  });
});
