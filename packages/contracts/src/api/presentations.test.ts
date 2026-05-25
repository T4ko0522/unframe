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
const UUID_C = "33333333-3333-4333-8333-333333333333";

const textElement = {
  id: UUID_A,
  type: "text" as const,
  transform: identityTransform,
  text: "hi",
  fontSize: 24,
  fontColor: "#000",
  fontFamily: "Inter",
  fontWeight: "normal" as const,
  textAlign: "left" as const,
};

const emptyContent = {
  elements: [],
  background: "#ffffff",
  notes: "",
} as const;

describe("CreatePresentationRequestSchema", () => {
  it("accepts a minimal payload with only title (slides omitted)", () => {
    const result = CreatePresentationRequestSchema.safeParse({ title: "Demo" });
    expect(result.success).toBe(true);
  });

  it("accepts a payload with a single empty slide", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      slides: [{ content: emptyContent }],
    });
    expect(result.success).toBe(true);
  });

  it("accepts multiple slides", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      slides: [
        { content: emptyContent },
        { content: { ...emptyContent, notes: "second" } },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("accepts thumbnailAssetId = null explicitly", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      thumbnailAssetId: null,
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty title", () => {
    const result = CreatePresentationRequestSchema.safeParse({ title: "" });
    expect(result.success).toBe(false);
  });

  it("rejects an empty slides array (must have at least 1 if provided)", () => {
    const result = CreatePresentationRequestSchema.safeParse({ title: "Demo", slides: [] });
    expect(result.success).toBe(false);
  });

  it("rejects invalid element type inside a slide", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      slides: [
        {
          content: {
            ...emptyContent,
            elements: [{ id: UUID_A, type: "video", transform: identityTransform }],
          },
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects when content.background is missing", () => {
    const result = CreatePresentationRequestSchema.safeParse({
      title: "Demo",
      slides: [{ content: { elements: [], notes: "" } }],
    });
    expect(result.success).toBe(false);
  });
});

describe("UpdatePresentationRequestSchema", () => {
  it("requires at least one field", () => {
    expect(UpdatePresentationRequestSchema.safeParse({}).success).toBe(false);
  });

  it("accepts thumbnailAssetId: null (to clear)", () => {
    expect(
      UpdatePresentationRequestSchema.safeParse({ thumbnailAssetId: null }).success,
    ).toBe(true);
  });

  it("accepts a slides-only update", () => {
    expect(
      UpdatePresentationRequestSchema.safeParse({
        slides: [{ content: emptyContent }],
      }).success,
    ).toBe(true);
  });

  it("rejects malformed transform inside a slide", () => {
    const result = UpdatePresentationRequestSchema.safeParse({
      slides: [
        {
          content: {
            ...emptyContent,
            elements: [
              {
                ...textElement,
                transform: {
                  ...identityTransform,
                  position: { ...identityTransform.position, x: "0" },
                },
              },
            ],
          },
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an empty slides array", () => {
    expect(
      UpdatePresentationRequestSchema.safeParse({ slides: [] }).success,
    ).toBe(false);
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

describe("PresentationSchema (GET /:id response)", () => {
  it("accepts a presentation with a single slide", () => {
    const result = PresentationSchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: null,
      slides: [
        {
          id: UUID_B,
          orderIndex: 0,
          content: { ...emptyContent, elements: [textElement] },
        },
      ],
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a presentation with multiple slides in order", () => {
    const result = PresentationSchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: null,
      slides: [
        { id: UUID_B, orderIndex: 0, content: emptyContent },
        { id: UUID_C, orderIndex: 1, content: { ...emptyContent, notes: "second" } },
      ],
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects when slides array is empty", () => {
    const result = PresentationSchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: null,
      slides: [],
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(false);
  });

  it("response Presentation can carry src on image / model elements (read-only field)", () => {
    const result = PresentationSchema.safeParse({
      id: UUID_A,
      title: "Demo",
      thumbnailUrl: null,
      slides: [
        {
          id: UUID_B,
          orderIndex: 0,
          content: {
            ...emptyContent,
            elements: [
              {
                id: UUID_C,
                type: "image",
                transform: identityTransform,
                assetId: UUID_C,
                src: "https://example.com/x.png",
              },
            ],
          },
        },
      ],
      createdAt: "2026-05-19T12:00:00.000Z",
      updatedAt: "2026-05-19T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});
