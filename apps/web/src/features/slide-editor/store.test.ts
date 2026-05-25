/**
 * editor store のスモークテスト。Undo/Redo パスがストア統合後も動くことを確認する。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createDemoPresentation } from "./domain/demo";
import { createId, type TextElement } from "./domain/presentation";
import { editorActions, useEditorStore } from "./store";

function makeText(): TextElement {
  return {
    id: createId("text"),
    type: "text",
    x: 10,
    y: 20,
    z: 0,
    width: 100,
    height: 30,
    rotation: 0,
    content: "hi",
    fontSize: 18,
    fontColor: "#000",
    fontFamily: "sans-serif",
    fontWeight: "normal",
    textAlign: "left",
  };
}

describe("editor store", () => {
  beforeEach(() => {
    editorActions.loadPresentation(createDemoPresentation());
  });

  it("addElement → selectedElement に反映される", () => {
    const el = makeText();
    editorActions.addElement(el);
    const slide = useEditorStore.getState().presentation?.slides[0];
    expect(slide?.elements.some((e) => e.id === el.id)).toBe(true);
    expect(useEditorStore.getState().selectedElementId).toBe(el.id);
  });

  it("updateElement + undo で値が元に戻る", () => {
    const el = makeText();
    editorActions.addElement(el);
    editorActions.updateElement(el.id, { x: 999 });
    const slide = useEditorStore.getState().presentation?.slides[0];
    expect(slide?.elements.find((e) => e.id === el.id)?.x).toBe(999);

    editorActions.undo();
    const slideAfter = useEditorStore.getState().presentation?.slides[0];
    expect(slideAfter?.elements.find((e) => e.id === el.id)?.x).toBe(10);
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
});
