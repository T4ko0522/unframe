import { beforeEach, describe, expect, it } from "vitest";
import {
  addElementCommand,
  moveElementCommand,
  removeElementCommand,
  resizeElementCommand,
  rotateElementCommand,
  type SlideMutator,
  updateElementCommand,
} from "./commands";
import { HistoryManager } from "./history";
import {
  createId,
  identityTransform,
  type Slide,
  type TextElement,
} from "./presentation";

function makeSlide(): Slide {
  return {
    id: createId(),
    content: { background: "#ffffff", notes: "", elements: [] },
  };
}

function makeText(overrides: Partial<TextElement> = {}): TextElement {
  return {
    id: createId(),
    type: "text",
    transform: identityTransform(),
    text: "hello",
    fontSize: 24,
    fontColor: "#000000",
    fontFamily: "sans-serif",
    fontWeight: "normal",
    textAlign: "left",
    ...overrides,
  };
}

describe("element commands with HistoryManager", () => {
  let history: HistoryManager;
  let slide: Slide;
  let mutator: SlideMutator;

  beforeEach(() => {
    history = new HistoryManager();
    slide = makeSlide();
    mutator = {
      insertElement(_, element, atIndex) {
        if (typeof atIndex === "number") slide.content.elements.splice(atIndex, 0, element);
        else slide.content.elements.push(element);
      },
      removeElement(_, elementId) {
        const index = slide.content.elements.findIndex((e) => e.id === elementId);
        if (index === -1) return null;
        const removed = slide.content.elements[index];
        if (!removed) return null;
        slide.content.elements.splice(index, 1);
        return { element: removed, index };
      },
      updateElement(_, elementId, patch) {
        const target = slide.content.elements.find((e) => e.id === elementId);
        if (!target) return null;
        const before = structuredClone(target);
        Object.assign(target, patch);
        return before;
      },
      insertSlide() {
        throw new Error("not used");
      },
      removeSlide() {
        throw new Error("not used");
      },
      reorderSlides() {
        throw new Error("not used");
      },
    };
  });

  it("add → undo → redo roundtrips an element", () => {
    const text = makeText();
    history.execute(addElementCommand(mutator, slide.id, text));
    expect(slide.content.elements).toHaveLength(1);

    history.undo();
    expect(slide.content.elements).toHaveLength(0);

    history.redo();
    expect(slide.content.elements).toHaveLength(1);
    expect(slide.content.elements[0]?.id).toBe(text.id);
  });

  it("remove preserves index for undo", () => {
    const a = makeText({ id: createId(), text: "a" });
    const b = makeText({ id: createId(), text: "b" });
    const c = makeText({ id: createId(), text: "c" });
    slide.content.elements.push(a, b, c);

    history.execute(removeElementCommand(mutator, slide.id, b.id));
    expect(slide.content.elements.map((e) => e.id)).toEqual([a.id, c.id]);

    history.undo();
    expect(slide.content.elements.map((e) => e.id)).toEqual([a.id, b.id, c.id]);
  });

  it("updateElement reverts only the patched fields", () => {
    const text = makeText({ text: "before", fontSize: 20 });
    slide.content.elements.push(text);

    history.execute(
      updateElementCommand<TextElement>(mutator, slide.id, text.id, { text: "after" }),
    );
    expect((slide.content.elements[0] as TextElement).text).toBe("after");
    expect((slide.content.elements[0] as TextElement).fontSize).toBe(20);

    history.undo();
    expect((slide.content.elements[0] as TextElement).text).toBe("before");
    expect((slide.content.elements[0] as TextElement).fontSize).toBe(20);
  });

  it("moveElement updates only position and preserves rotation/scale", () => {
    const text = makeText();
    // 事前に rotation/scale を非自明な値にしておく → move が壊さないことを確認する
    text.transform = {
      position: { x: 10, y: 20, z: 0 },
      rotation: { x: 0, y: 0, z: 45 },
      scale: { x: 200, y: 80, z: 1 },
    };
    slide.content.elements.push(text);

    history.execute(moveElementCommand(mutator, slide.id, text.id, { x: 999 }));
    const moved = slide.content.elements[0] as TextElement;
    expect(moved.transform.position).toEqual({ x: 999, y: 20, z: 0 });
    expect(moved.transform.rotation.z).toBe(45);
    expect(moved.transform.scale).toEqual({ x: 200, y: 80, z: 1 });

    history.undo();
    const reverted = slide.content.elements[0] as TextElement;
    expect(reverted.transform.position).toEqual({ x: 10, y: 20, z: 0 });
    expect(reverted.transform.rotation.z).toBe(45);
  });

  it("resizeElement updates only scale", () => {
    const text = makeText();
    text.transform = {
      position: { x: 10, y: 20, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 100, y: 50, z: 1 },
    };
    slide.content.elements.push(text);

    history.execute(resizeElementCommand(mutator, slide.id, text.id, { x: 400, y: 200 }));
    const resized = slide.content.elements[0] as TextElement;
    expect(resized.transform.scale).toEqual({ x: 400, y: 200, z: 1 });
    expect(resized.transform.position).toEqual({ x: 10, y: 20, z: 0 });

    history.undo();
    const reverted = slide.content.elements[0] as TextElement;
    expect(reverted.transform.scale).toEqual({ x: 100, y: 50, z: 1 });
  });

  it("rotateElement updates only rotation and is undoable", () => {
    const text = makeText();
    slide.content.elements.push(text);

    history.execute(rotateElementCommand(mutator, slide.id, text.id, { z: 30 }));
    const rotated = slide.content.elements[0] as TextElement;
    expect(rotated.transform.rotation).toEqual({ x: 0, y: 0, z: 30 });

    history.undo();
    const reverted = slide.content.elements[0] as TextElement;
    expect(reverted.transform.rotation).toEqual({ x: 0, y: 0, z: 0 });
  });
});
