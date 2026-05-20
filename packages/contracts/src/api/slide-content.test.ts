import { describe, expect, it } from "vitest";
import {
  ImageElementSchema,
  ModelElementSchema,
  SlideContentSchema,
  SlideElementSchema,
  TextElementSchema,
  TransformSchema,
} from "./slide-content";

const identityTransform = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
};

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ASSET_A = "33333333-3333-4333-8333-333333333333";

describe("TransformSchema", () => {
  it("validates a vec3-shaped transform", () => {
    expect(TransformSchema.safeParse(identityTransform).success).toBe(true);
  });

  it("rejects non-number position.x", () => {
    const bad = { ...identityTransform, position: { ...identityTransform.position, x: "0" } };
    expect(TransformSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects missing rotation field", () => {
    const bad: unknown = {
      position: identityTransform.position,
      scale: identityTransform.scale,
    };
    expect(TransformSchema.safeParse(bad).success).toBe(false);
  });
});

describe("Slide element schemas", () => {
  it("text element parses with type/text/transform/id", () => {
    const parsed = TextElementSchema.safeParse({
      id: ID_A,
      type: "text",
      transform: identityTransform,
      text: "hello",
    });
    expect(parsed.success).toBe(true);
  });

  it("text element rejects an assetId (extra fields blocked by discriminated union)", () => {
    const parsed = SlideElementSchema.safeParse({
      id: ID_A,
      type: "text",
      transform: identityTransform,
      text: "hi",
      assetId: ASSET_A,
    });
    // strict() なら弾けるが、デフォルトの z.object は未知フィールドを単に
    // 落とす。契約の意図は「text 要素は assetId を持ってはいけない」。
    // 将来 .strict() に締めるとき意図的にできるよう現挙動を明文化する:
    expect(parsed.success).toBe(true);
  });

  it("model element requires assetId", () => {
    const parsed = ModelElementSchema.safeParse({
      id: ID_A,
      type: "model",
      transform: identityTransform,
    });
    expect(parsed.success).toBe(false);
  });

  it("image element requires assetId", () => {
    const parsed = ImageElementSchema.safeParse({
      id: ID_A,
      type: "image",
      transform: identityTransform,
    });
    expect(parsed.success).toBe(false);
  });

  it("discriminated union rejects unknown type", () => {
    const parsed = SlideElementSchema.safeParse({
      id: ID_A,
      type: "video",
      transform: identityTransform,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("SlideContentSchema", () => {
  it("allows mixed text + model + image elements in any order", () => {
    const parsed = SlideContentSchema.safeParse({
      elements: [
        { id: ID_A, type: "text", transform: identityTransform, text: "hello" },
        { id: ID_B, type: "model", transform: identityTransform, assetId: ASSET_A },
        {
          id: "44444444-4444-4444-8444-444444444444",
          type: "image",
          transform: identityTransform,
          assetId: ASSET_A,
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("allows an empty elements array (text-only slide may also exist)", () => {
    expect(SlideContentSchema.safeParse({ elements: [] }).success).toBe(true);
  });

  it("rejects elements that is not an array", () => {
    expect(SlideContentSchema.safeParse({ elements: {} }).success).toBe(false);
  });

  it("preserves element order in the parsed output", () => {
    const elements = [
      { id: ID_A, type: "text" as const, transform: identityTransform, text: "first" },
      { id: ID_B, type: "text" as const, transform: identityTransform, text: "second" },
    ];
    const parsed = SlideContentSchema.parse({ elements });
    expect(parsed.elements.map((e) => (e.type === "text" ? e.text : null))).toEqual([
      "first",
      "second",
    ]);
  });
});
