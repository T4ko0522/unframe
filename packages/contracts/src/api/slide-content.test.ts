import { describe, expect, it } from "vitest";
import {
  ImageElementSchema,
  ModelElementSchema,
  ShapeElementSchema,
  SlideContentSchema,
  SlideElementSchema,
  StoredImageElementSchema,
  StoredModelElementSchema,
  StoredSlideContentSchema,
  StoredSlideElementSchema,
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
const ID_C = "44444444-4444-4444-8444-444444444444";
const ID_D = "55555555-5555-4555-8555-555555555555";
const ASSET_A = "33333333-3333-4333-8333-333333333333";

const textBase = {
  id: ID_A,
  type: "text" as const,
  transform: identityTransform,
  text: "hello",
  fontSize: 24,
  fontColor: "#000000",
  fontFamily: "Inter",
  fontWeight: "normal" as const,
  textAlign: "left" as const,
};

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

describe("TextElementSchema", () => {
  it("requires fontSize / fontColor / fontFamily / fontWeight / textAlign in addition to text", () => {
    expect(TextElementSchema.safeParse(textBase).success).toBe(true);
  });

  it("rejects when fontSize is missing", () => {
    const { fontSize: _omitted, ...without } = textBase;
    expect(TextElementSchema.safeParse(without).success).toBe(false);
  });

  it("rejects fontWeight outside the allowed enum", () => {
    expect(
      TextElementSchema.safeParse({ ...textBase, fontWeight: "ultra" }).success,
    ).toBe(false);
  });

  it("rejects textAlign outside the allowed enum", () => {
    expect(
      TextElementSchema.safeParse({ ...textBase, textAlign: "justify" }).success,
    ).toBe(false);
  });

  it("rejects negative fontSize", () => {
    expect(TextElementSchema.safeParse({ ...textBase, fontSize: -1 }).success).toBe(false);
  });
});

describe("Model / Image element schemas (response vs stored)", () => {
  const modelBase = {
    id: ID_A,
    type: "model" as const,
    transform: identityTransform,
    assetId: ASSET_A,
    displayName: "Robot",
  };

  it("response ModelElementSchema accepts optional src (URL)", () => {
    const parsed = ModelElementSchema.safeParse({
      ...modelBase,
      src: "https://cdn.example.com/robot.glb",
    });
    expect(parsed.success).toBe(true);
  });

  it("response ModelElementSchema accepts when src is omitted", () => {
    expect(ModelElementSchema.safeParse(modelBase).success).toBe(true);
  });

  it("response ModelElementSchema requires displayName", () => {
    const { displayName: _omit, ...without } = modelBase;
    expect(ModelElementSchema.safeParse(without).success).toBe(false);
  });

  it("StoredModelElementSchema accepts the same shape sans src", () => {
    expect(StoredModelElementSchema.safeParse(modelBase).success).toBe(true);
  });

  const imageBase = {
    id: ID_A,
    type: "image" as const,
    transform: identityTransform,
    assetId: ASSET_A,
  };

  it("response ImageElementSchema accepts optional alt and optional src", () => {
    const parsed = ImageElementSchema.safeParse({
      ...imageBase,
      alt: "robot",
      src: "https://cdn.example.com/robot.png",
    });
    expect(parsed.success).toBe(true);
  });

  it("response ImageElementSchema rejects bad src URL", () => {
    expect(
      ImageElementSchema.safeParse({ ...imageBase, src: "not-a-url" }).success,
    ).toBe(false);
  });

  it("StoredImageElementSchema mirrors the input shape without src", () => {
    expect(StoredImageElementSchema.safeParse(imageBase).success).toBe(true);
  });
});

describe("ShapeElementSchema", () => {
  const shapeBase = {
    id: ID_A,
    type: "shape" as const,
    transform: identityTransform,
    shape: "rectangle" as const,
    fillColor: "#ff0000",
    strokeColor: "#000000",
    strokeWidth: 1,
  };

  it("accepts a rectangle shape", () => {
    expect(ShapeElementSchema.safeParse(shapeBase).success).toBe(true);
  });

  it("accepts an ellipse shape", () => {
    expect(
      ShapeElementSchema.safeParse({ ...shapeBase, shape: "ellipse" }).success,
    ).toBe(true);
  });

  it("rejects other shape variants", () => {
    expect(
      ShapeElementSchema.safeParse({ ...shapeBase, shape: "triangle" }).success,
    ).toBe(false);
  });

  it("rejects negative strokeWidth", () => {
    expect(
      ShapeElementSchema.safeParse({ ...shapeBase, strokeWidth: -1 }).success,
    ).toBe(false);
  });
});

describe("SlideElementSchema discriminated union", () => {
  it("accepts text / model / image / shape variants", () => {
    const text = textBase;
    const model = {
      id: ID_B,
      type: "model" as const,
      transform: identityTransform,
      assetId: ASSET_A,
      displayName: "Robot",
    };
    const image = {
      id: ID_C,
      type: "image" as const,
      transform: identityTransform,
      assetId: ASSET_A,
    };
    const shape = {
      id: ID_D,
      type: "shape" as const,
      transform: identityTransform,
      shape: "rectangle" as const,
      fillColor: "#000",
      strokeColor: "#000",
      strokeWidth: 0,
    };

    expect(SlideElementSchema.safeParse(text).success).toBe(true);
    expect(SlideElementSchema.safeParse(model).success).toBe(true);
    expect(SlideElementSchema.safeParse(image).success).toBe(true);
    expect(SlideElementSchema.safeParse(shape).success).toBe(true);
  });

  it("rejects an unknown type", () => {
    expect(
      SlideElementSchema.safeParse({
        id: ID_A,
        type: "video",
        transform: identityTransform,
      }).success,
    ).toBe(false);
  });
});

describe("StoredSlideElementSchema (= write input)", () => {
  // 仕様: src は response 専用の read-only フィールド。Stored 側 schema は
  // src を「拒否」せず「黙って捨てる」ことで、client が誤って src を載せても
  // DB に persist されない安全弁として機能する。z.object のデフォルト挙動
  // (unknown field を strip) をそのまま契約として採用している。
  it("silently strips `src` from a stored model element (write input must not persist src)", () => {
    const parsed = StoredSlideElementSchema.safeParse({
      id: ID_A,
      type: "model",
      transform: identityTransform,
      assetId: ASSET_A,
      displayName: "Robot",
      src: "https://cdn.example.com/robot.glb",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.type === "model") {
      expect("src" in parsed.data).toBe(false);
    }
  });

  it("silently strips `src` from a stored image element", () => {
    const parsed = StoredSlideElementSchema.safeParse({
      id: ID_A,
      type: "image",
      transform: identityTransform,
      assetId: ASSET_A,
      src: "https://cdn.example.com/x.png",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.type === "image") {
      expect("src" in parsed.data).toBe(false);
    }
  });
});

describe("SlideContentSchema (response)", () => {
  it("requires background and notes alongside elements", () => {
    const parsed = SlideContentSchema.safeParse({
      elements: [],
      background: "#ffffff",
      notes: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects when background is missing", () => {
    expect(
      SlideContentSchema.safeParse({ elements: [], notes: "" }).success,
    ).toBe(false);
  });

  it("rejects when notes is missing", () => {
    expect(
      SlideContentSchema.safeParse({ elements: [], background: "#fff" }).success,
    ).toBe(false);
  });

  it("rejects when background is an empty string", () => {
    expect(
      SlideContentSchema.safeParse({ elements: [], background: "", notes: "" }).success,
    ).toBe(false);
  });

  it("allows notes as empty string", () => {
    expect(
      SlideContentSchema.safeParse({ elements: [], background: "#fff", notes: "" }).success,
    ).toBe(true);
  });

  it("accepts mixed text + model + image + shape elements and preserves order", () => {
    const result = SlideContentSchema.parse({
      background: "#fff",
      notes: "memo",
      elements: [
        textBase,
        { id: ID_B, type: "model", transform: identityTransform, assetId: ASSET_A, displayName: "R" },
        { id: ID_C, type: "image", transform: identityTransform, assetId: ASSET_A },
        {
          id: ID_D,
          type: "shape",
          transform: identityTransform,
          shape: "rectangle",
          fillColor: "#fff",
          strokeColor: "#000",
          strokeWidth: 1,
        },
      ],
    });
    expect(result.elements.map((e) => e.type)).toEqual(["text", "model", "image", "shape"]);
  });

  it("rejects elements that is not an array", () => {
    expect(
      SlideContentSchema.safeParse({ elements: {}, background: "#fff", notes: "" }).success,
    ).toBe(false);
  });
});

describe("StoredSlideContentSchema (write input / DB jsonb)", () => {
  it("accepts the same shape without src on image/model", () => {
    const parsed = StoredSlideContentSchema.safeParse({
      background: "#fff",
      notes: "",
      elements: [
        textBase,
        {
          id: ID_B,
          type: "model",
          transform: identityTransform,
          assetId: ASSET_A,
          displayName: "Robot",
        },
        { id: ID_C, type: "image", transform: identityTransform, assetId: ASSET_A },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
