import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GetManifestResponseSchema } from "@unframe/contracts/api";
import { createTestApp, jsonRequest } from "../../test/app";
import { createFakeStorage, type FakeStorage } from "../../test/fake-storage";
import {
  emptyContent,
  imageElement,
  insertAsset,
  modelElement,
  shapeElement,
  textElement,
} from "../../test/factories";
import type { StoredSlideElement } from "@unframe/contracts/api";
import { closeTestDb, setupTestDb, truncateAll, type TestDb } from "../../test/setup-db";

let db: TestDb;
let storage: FakeStorage;
let app: ReturnType<typeof createTestApp>;

beforeAll(async () => {
  db = await setupTestDb();
});

afterAll(async () => {
  await closeTestDb(db);
});

beforeEach(async () => {
  await truncateAll(db);
  storage = createFakeStorage();
  app = createTestApp(db, storage);
});

async function createPresentation(opts: {
  title: string;
  elements: StoredSlideElement[];
  thumbnailAssetId?: string;
}): Promise<string> {
  const res = await jsonRequest(app, "POST", "/presentations", {
    title: opts.title,
    ...(opts.thumbnailAssetId ? { thumbnailAssetId: opts.thumbnailAssetId } : {}),
    slides: [{ content: emptyContent(opts.elements) }],
  });
  return ((await res.json()) as { id: string }).id;
}

describe("GET /presentations/:id/manifest", () => {
  it("M1: returns text + model + image with assetId resolved to asset object", async () => {
    const model = await insertAsset(db);
    const image = await insertAsset(db, { mimeType: "image/png", filename: "p.png" });
    const id = await createPresentation({
      title: "Demo",
      elements: [textElement("hello"), modelElement(model.id), imageElement(image.id)],
    });

    const res = await jsonRequest(app, "GET", `/presentations/${id}/manifest`);
    expect(res.status).toBe(200);
    const body = GetManifestResponseSchema.parse(await res.json());

    expect(body.presentationId).toBe(id);
    expect(body.slides).toHaveLength(1);
    const slide = body.slides[0];
    expect(slide?.elements).toHaveLength(3);

    const text = slide?.elements.find((e) => e.type === "text");
    expect(text?.type).toBe("text");
    if (text?.type === "text") expect(text.text).toBe("hello");

    const modelEl = slide?.elements.find((e) => e.type === "model");
    if (modelEl?.type === "model") {
      expect(modelEl.asset.assetId).toBe(model.id);
      expect(modelEl.asset.url).toContain(model.storageKey);
      expect(modelEl.asset.mimeType).toBe("application/octet-stream");
    } else {
      throw new Error("model element missing");
    }

    const imageEl = slide?.elements.find((e) => e.type === "image");
    if (imageEl?.type === "image") {
      expect(imageEl.asset.assetId).toBe(image.id);
      expect(imageEl.asset.filename).toBe("p.png");
    } else {
      throw new Error("image element missing");
    }
  });

  it("M2: returns 200 with a text-only slide (no assets joined)", async () => {
    const id = await createPresentation({
      title: "Text only",
      elements: [textElement("just text")],
    });
    const res = await jsonRequest(app, "GET", `/presentations/${id}/manifest`);
    expect(res.status).toBe(200);
    const body = GetManifestResponseSchema.parse(await res.json());
    expect(body.slides[0]?.elements).toHaveLength(1);
    expect(body.slides[0]?.elements[0]?.type).toBe("text");
  });

  it("M2-bis: returns 200 with zero-element slide", async () => {
    const id = await createPresentation({ title: "Empty", elements: [] });
    const res = await jsonRequest(app, "GET", `/presentations/${id}/manifest`);
    expect(res.status).toBe(200);
    const body = GetManifestResponseSchema.parse(await res.json());
    expect(body.slides[0]?.elements).toEqual([]);
  });

  it("returns 404 for unknown presentation id", async () => {
    const res = await jsonRequest(
      app,
      "GET",
      `/presentations/00000000-0000-4000-8000-000000000000/manifest`,
    );
    expect(res.status).toBe(404);
  });

  it("M3: round-trips a shape element (asset 不要)", async () => {
    const id = await createPresentation({
      title: "Shape",
      elements: [shapeElement({ shape: "ellipse" })],
    });
    const res = await jsonRequest(app, "GET", `/presentations/${id}/manifest`);
    expect(res.status).toBe(200);
    const body = GetManifestResponseSchema.parse(await res.json());
    const els = body.slides[0]?.elements ?? [];
    expect(els).toHaveLength(1);
    const shape = els[0];
    if (shape?.type === "shape") {
      expect(shape.shape).toBe("ellipse");
      expect(shape.fillColor).toBe("#ffffff");
    } else {
      throw new Error("shape element missing");
    }
  });

  it("excludes thumbnail from manifest (thumbnail is WebApp-only)", async () => {
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const id = await createPresentation({
      title: "T",
      thumbnailAssetId: thumb.id,
      elements: [textElement("x")],
    });
    const res = await jsonRequest(app, "GET", `/presentations/${id}/manifest`);
    const body = GetManifestResponseSchema.parse(await res.json());
    const types = body.slides.flatMap((s) => s.elements.map((e) => e.type));
    expect(types).toEqual(["text"]);
  });
});
