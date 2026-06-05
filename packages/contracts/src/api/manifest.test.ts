import { describe, expect, it } from "vitest";
import { GetManifestResponseSchema, ManifestElementSchema } from "./manifest";

const identityTransform = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
};

const PID = "11111111-1111-4111-8111-111111111111";
const SID = "22222222-2222-4222-8222-222222222222";
const EID = "33333333-3333-4333-8333-333333333333";
const AID = "44444444-4444-4444-8444-444444444444";

const sampleAsset = {
  assetId: AID,
  url: "https://example.supabase.co/storage/v1/object/public/assets/x.fbx",
  filename: "x.fbx",
  mimeType: "application/octet-stream",
  sizeBytes: 1024,
};

describe("ManifestElementSchema", () => {
  it("accepts a text element with inline text (no asset)", () => {
    const result = ManifestElementSchema.safeParse({
      type: "text",
      id: EID,
      transform: identityTransform,
      text: "hello",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a model element with resolved asset", () => {
    const result = ManifestElementSchema.safeParse({
      type: "model",
      id: EID,
      transform: identityTransform,
      asset: sampleAsset,
    });
    expect(result.success).toBe(true);
  });

  it("accepts a model asset with explicit external resources", () => {
    const result = ManifestElementSchema.safeParse({
      type: "model",
      id: EID,
      transform: identityTransform,
      asset: {
        ...sampleAsset,
        resources: [
          {
            path: "textures/baseColor.png",
            url: "https://example.supabase.co/storage/v1/object/public/assets/baseColor.png",
            filename: "baseColor.png",
            mimeType: "image/png",
            sizeBytes: 2048,
          },
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects a model element that still carries assetId instead of asset", () => {
    const result = ManifestElementSchema.safeParse({
      type: "model",
      id: EID,
      transform: identityTransform,
      assetId: AID,
    });
    expect(result.success).toBe(false);
  });

  it("accepts a shape element (rectangle / ellipse) — asset 不要", () => {
    const rect = ManifestElementSchema.safeParse({
      type: "shape",
      id: EID,
      transform: identityTransform,
      shape: "rectangle",
      fillColor: "#ff0000",
      strokeColor: "#000000",
      strokeWidth: 1,
    });
    const ellipse = ManifestElementSchema.safeParse({
      type: "shape",
      id: EID,
      transform: identityTransform,
      shape: "ellipse",
      fillColor: "#00ff00",
      strokeColor: "#000000",
      strokeWidth: 0,
    });
    expect(rect.success).toBe(true);
    expect(ellipse.success).toBe(true);
  });

  it("rejects a shape element with an unknown shape kind", () => {
    const result = ManifestElementSchema.safeParse({
      type: "shape",
      id: EID,
      transform: identityTransform,
      shape: "triangle",
      fillColor: "#ff0000",
      strokeColor: "#000000",
      strokeWidth: 1,
    });
    expect(result.success).toBe(false);
  });
});

describe("GetManifestResponseSchema", () => {
  it("accepts a 1-slide manifest with text + model + image", () => {
    const result = GetManifestResponseSchema.safeParse({
      presentationId: PID,
      title: "Demo",
      slides: [
        {
          id: SID,
          orderIndex: 0,
          elements: [
            { type: "text", id: EID, transform: identityTransform, text: "hello" },
            {
              type: "model",
              id: "55555555-5555-4555-8555-555555555555",
              transform: identityTransform,
              asset: sampleAsset,
            },
            {
              type: "image",
              id: "66666666-6666-4666-8666-666666666666",
              transform: identityTransform,
              asset: { ...sampleAsset, mimeType: "image/png" },
            },
          ],
        },
      ],
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a slide with zero elements (M2 case still 200)", () => {
    const result = GetManifestResponseSchema.safeParse({
      presentationId: PID,
      title: "Empty",
      slides: [{ id: SID, orderIndex: 0, elements: [] }],
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});
