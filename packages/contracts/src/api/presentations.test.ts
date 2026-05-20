import { describe, expect, it } from "vitest";
import {
  CreatePresentationRequestSchema,
  PresentationSchema,
  PresentationSummarySchema,
  UpdatePresentationRequestSchema,
} from "./presentations";

const identityTransform = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
};

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

describe("CreatePresentationRequestSchema", () => {
  it("accepts a minimal create payload (title + empty slide content)", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      slide: { content: { elements: [] } },
    });
    expect(result.success).toBe(true);
  });

  it("accepts thumbnailAssetId = null explicitly", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      thumbnailAssetId: null,
      slide: { content: { elements: [] } },
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty title", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "",
      slide: { content: { elements: [] } },
    });
    expect(result.success).toBe(false);
  });

  it("rejects when slide is missing", () => {
    const result = CreatePresentationRequestSchema.safeParse({ title: "x" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid element type in slide content (E2)", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      slide: {
        content: {
          elements: [{ id: UUID_A, type: "video", transform: identityTransform }],
        },
      },
    });
    expect(result.success).toBe(false);
  });
});

describe("UpdatePresentationRequestSchema", () => {
  it("requires at least one field", () => {
    expect(UpdatePresentationRequestSchema.safeParse({}).success).toBe(false);
  });

  it("accepts thumbnailAssetId: null (to clear)", () => {
    expect(UpdatePresentationRequestSchema.safeParse({ thumbnailAssetId: null }).success).toBe(
      true,
    );
  });

  it("accepts a content-only update", () => {
    expect(
      UpdatePresentationRequestSchema.safeParse({
        content: { elements: [] },
      }).success,
    ).toBe(true);
  });

  it("rejects malformed transform inside content (P5)", () => {
    const result = UpdatePresentationRequestSchema.safeParse({
      content: {
        elements: [
          {
            id: UUID_A,
            type: "text",
            text: "x",
            transform: {
              ...identityTransform,
              position: { ...identityTransform.position, x: "0" },
            },
          },
        ],
      },
    });
    expect(result.success).toBe(false);
  });
});

describe("PresentationSummarySchema", () => {
  it("accepts a row-shaped summary", () => {
    const result = PresentationSummarySchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: "https://example.com/x.png",
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("accepts thumbnailUrl null", () => {
    const result = PresentationSummarySchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: null,
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});

describe("PresentationSchema (GET /:id)", () => {
  it("accepts a presentation with slide content", () => {
    const result = PresentationSchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: null,
      slide: {
        id: UUID_B,
        orderIndex: 0,
        content: {
          elements: [{ id: UUID_A, type: "text", transform: identityTransform, text: "hi" }],
        },
      },
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});
