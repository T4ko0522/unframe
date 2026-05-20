import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { PresentationListResponseSchema, PresentationSchema } from "@unframe/contracts/api";
import { presentations, slides } from "@unframe/contracts/db";
import { createTestApp, jsonRequest } from "../../test/app";
import { createFakeStorage, type FakeStorage } from "../../test/fake-storage";
import {
  IDENTITY_TRANSFORM,
  imageElement,
  insertAsset,
  modelElement,
  textElement,
} from "../../test/factories";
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

describe("POST /presentations", () => {
  it("P1: persists a presentation + slide jsonb + thumbnailAssetId", async () => {
    const model = await insertAsset(db);
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      thumbnailAssetId: thumb.id,
      slide: {
        content: {
          elements: [textElement("hi"), modelElement(model.id)],
        },
      },
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string };
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);

    const [pres] = await db.select().from(presentations).where(eq(presentations.id, body.id));
    expect(pres?.title).toBe("Demo");
    expect(pres?.thumbnailAssetId).toBe(thumb.id);

    const slideRows = await db.select().from(slides).where(eq(slides.presentationId, body.id));
    expect(slideRows).toHaveLength(1);
    expect(slideRows[0]?.content.elements).toHaveLength(2);
  });

  it("P2: rejects when content.elements[].assetId does not exist (400)", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      slide: {
        content: {
          elements: [modelElement("00000000-0000-4000-8000-000000000000")],
        },
      },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("validation_error");
  });

  it("P3: rejects when thumbnailAssetId does not exist (400)", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      thumbnailAssetId: "00000000-0000-4000-8000-000000000000",
      slide: { content: { elements: [] } },
    });
    expect(res.status).toBe(400);
  });
});

describe("PUT /presentations/:id", () => {
  async function seed() {
    const model = await insertAsset(db);
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      slide: { content: { elements: [textElement("v1"), modelElement(model.id)] } },
    });
    const { id } = (await res.json()) as { id: string };
    return { id, model };
  }

  it("P4: PUT content fully replaces the jsonb (no partial patch)", async () => {
    const { id } = await seed();
    const newModel = await insertAsset(db);
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      content: { elements: [textElement("v2"), modelElement(newModel.id)] },
    });
    expect(res.status).toBe(200);
    const slideRows = await db.select().from(slides).where(eq(slides.presentationId, id));
    expect(slideRows[0]?.content.elements).toHaveLength(2);
    const texts = slideRows[0]?.content.elements
      .filter((e) => e.type === "text")
      .map((e) => (e as { text: string }).text);
    expect(texts).toEqual(["v2"]);
  });

  it("P5: rejects malformed content (transform.position.x as string) with 400", async () => {
    const { id } = await seed();
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      content: {
        elements: [
          {
            id: crypto.randomUUID(),
            type: "text",
            text: "x",
            transform: { ...IDENTITY_TRANSFORM, position: { x: "0", y: 0, z: 0 } },
          },
        ],
      },
    });
    expect(res.status).toBe(400);
  });

  it("T1: changing thumbnailAssetId returns the new thumbnailUrl", async () => {
    const { id } = await seed();
    const newThumb = await insertAsset(db, { mimeType: "image/png" });
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      thumbnailAssetId: newThumb.id,
    });
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.thumbnailUrl).toContain(newThumb.id);
  });

  it("T2: thumbnailAssetId: null clears the thumbnail (asset row remains)", async () => {
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      thumbnailAssetId: thumb.id,
      slide: { content: { elements: [] } },
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      thumbnailAssetId: null,
    });
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.thumbnailUrl).toBeNull();
  });

  it("returns 404 for an unknown id", async () => {
    const res = await jsonRequest(
      app,
      "PUT",
      `/presentations/00000000-0000-4000-8000-000000000000`,
      { title: "x" },
    );
    expect(res.status).toBe(404);
  });

  it("rejects an empty PUT body with 400 (no field to update)", async () => {
    const { id } = await seed();
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {});
    expect(res.status).toBe(400);
  });
});

describe("GET /presentations/:id", () => {
  it("P6: returns a presentation with slide + null thumbnailUrl when unset", async () => {
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      slide: { content: { elements: [textElement("hi")] } },
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.thumbnailUrl).toBeNull();
    expect(body.slide.content.elements).toHaveLength(1);
  });

  it("returns 404 for unknown id", async () => {
    const res = await jsonRequest(
      app,
      "GET",
      `/presentations/00000000-0000-4000-8000-000000000000`,
    );
    expect(res.status).toBe(404);
  });
});

describe("GET /presentations", () => {
  it("P7: returns the list sorted by created_at desc with thumbnailUrl", async () => {
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const first = await jsonRequest(app, "POST", "/presentations", {
      title: "First",
      thumbnailAssetId: thumb.id,
      slide: { content: { elements: [] } },
    });
    const firstId = ((await first.json()) as { id: string }).id;
    // created_at が決定的に異なるよう少しスリープ
    await new Promise((r) => setTimeout(r, 20));
    const second = await jsonRequest(app, "POST", "/presentations", {
      title: "Second",
      slide: { content: { elements: [] } },
    });
    const secondId = ((await second.json()) as { id: string }).id;
    const res = await jsonRequest(app, "GET", "/presentations");
    expect(res.status).toBe(200);
    const body = PresentationListResponseSchema.parse(await res.json());
    expect(body.presentations.map((p) => p.id)).toEqual([secondId, firstId]);
    const firstSummary = body.presentations.find((p) => p.id === firstId);
    const secondSummary = body.presentations.find((p) => p.id === secondId);
    expect(firstSummary?.thumbnailUrl).toContain(thumb.id);
    expect(secondSummary?.thumbnailUrl).toBeNull();
  });
});

describe("element shapes (E1〜E3)", () => {
  it("E1: round-trips text + model + image in one slide", async () => {
    const model = await insertAsset(db);
    const image = await insertAsset(db, { mimeType: "image/png" });
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Triplet",
      slide: {
        content: { elements: [textElement("t"), modelElement(model.id), imageElement(image.id)] },
      },
    });
    expect(create.status).toBe(201);
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    const body = PresentationSchema.parse(await res.json());
    const types = body.slide.content.elements.map((e) => e.type);
    expect(types).toEqual(["text", "model", "image"]);
  });

  it("E2: rejects an unknown element type", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Bad",
      slide: {
        content: {
          elements: [
            {
              id: crypto.randomUUID(),
              type: "video",
              transform: IDENTITY_TRANSFORM,
              assetId: crypto.randomUUID(),
            },
          ],
        },
      },
    });
    expect(res.status).toBe(400);
  });

  it("E3: preserves element order on round-trip", async () => {
    const model = await insertAsset(db);
    const image = await insertAsset(db, { mimeType: "image/png" });
    const els = [imageElement(image.id), textElement("middle"), modelElement(model.id)];
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Order",
      slide: { content: { elements: els } },
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    const body = PresentationSchema.parse(await res.json());
    expect(body.slide.content.elements.map((e) => e.id)).toEqual(els.map((e) => e.id));
  });
});

describe("P8: ON DELETE SET NULL on thumbnailAssetId", () => {
  it("dropping the thumbnail asset clears the FK and leaves content untouched", async () => {
    const model = await insertAsset(db);
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "P8",
      thumbnailAssetId: thumb.id,
      slide: { content: { elements: [textElement("keep me"), modelElement(model.id)] } },
    });
    const { id } = (await create.json()) as { id: string };
    // Phase α の DELETE /assets を行を直接 DELETE することで模擬する
    const { assets: assetsTable } = await import("@unframe/contracts/db");
    await db.delete(assetsTable).where(eq(assetsTable.id, thumb.id));
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.thumbnailUrl).toBeNull();
    expect(body.slide.content.elements).toHaveLength(2);
  });
});
