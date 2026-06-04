import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { PresentationListResponseSchema, PresentationSchema } from "@unframe/contracts/api";
import { assets as assetsTable, presentations, slides } from "@unframe/contracts/db";
import { createTestApp, jsonRequest } from "../../test/app";
import { createFakeStorage, type FakeStorage } from "../../test/fake-storage";
import {
  emptyContent,
  IDENTITY_TRANSFORM,
  imageElement,
  insertAsset,
  modelElement,
  shapeElement,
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
      slides: [{ content: emptyContent([textElement("hi"), modelElement(model.id)]) }],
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
    expect(slideRows[0]?.content.background).toBe("#ffffff");
    expect(slideRows[0]?.content.notes).toBe("");
  });

  it("P1b: omitting slides creates an empty default slide", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", { title: "Auto" });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    const slideRows = await db.select().from(slides).where(eq(slides.presentationId, id));
    expect(slideRows).toHaveLength(1);
    expect(slideRows[0]?.orderIndex).toBe(0);
    expect(slideRows[0]?.content.elements).toEqual([]);
  });

  it("P1d: returns the existing presentation instead of creating a second one", async () => {
    const first = await jsonRequest(app, "POST", "/presentations", { title: "First" });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { id: string };

    const second = await jsonRequest(app, "POST", "/presentations", { title: "Second" });
    expect(second.status).toBe(201);
    const secondBody = (await second.json()) as { id: string };

    expect(secondBody.id).toBe(firstBody.id);
    const presentationRows = await db.select().from(presentations);
    expect(presentationRows).toHaveLength(1);
    expect(presentationRows[0]?.title).toBe("First");
  });

  it("P1c: persists multiple slides with orderIndex 0..N-1", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Multi",
      slides: [
        { content: emptyContent([textElement("first")]) },
        { content: emptyContent([textElement("second")]) },
        { content: emptyContent([textElement("third")]) },
      ],
    });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    const slideRows = await db
      .select()
      .from(slides)
      .where(eq(slides.presentationId, id))
      .orderBy(slides.orderIndex);
    expect(slideRows.map((s) => s.orderIndex)).toEqual([0, 1, 2]);
    const firstEls = slideRows[0]?.content.elements;
    const firstText = firstEls?.[0];
    expect(firstText?.type === "text" ? firstText.text : null).toBe("first");
  });

  it("P2: rejects when content.elements[].assetId does not exist (400)", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      slides: [
        {
          content: emptyContent([modelElement("00000000-0000-4000-8000-000000000000")]),
        },
      ],
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("validation_error");
  });

  it("P3: rejects when thumbnailAssetId does not exist (400)", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      thumbnailAssetId: "00000000-0000-4000-8000-000000000000",
      slides: [{ content: emptyContent() }],
    });
    expect(res.status).toBe(400);
  });
});

describe("PUT /presentations/:id", () => {
  async function seed() {
    const model = await insertAsset(db);
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      slides: [{ content: emptyContent([textElement("v1"), modelElement(model.id)]) }],
    });
    const { id } = (await res.json()) as { id: string };
    return { id, model };
  }

  it("P4: PUT slides fully replaces all slides (no partial patch)", async () => {
    const { id } = await seed();
    const newModel = await insertAsset(db);
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      slides: [{ content: emptyContent([textElement("v2"), modelElement(newModel.id)]) }],
    });
    expect(res.status).toBe(200);
    const slideRows = await db.select().from(slides).where(eq(slides.presentationId, id));
    expect(slideRows).toHaveLength(1);
    const els = slideRows[0]?.content.elements ?? [];
    const texts = els.filter((e) => e.type === "text").map((e) => (e as { text: string }).text);
    expect(texts).toEqual(["v2"]);
  });

  it("P4b: PUT slides can grow or shrink the slide count", async () => {
    const { id } = await seed();
    // 1 枚 → 3 枚
    const grow = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      slides: [
        { content: emptyContent([textElement("a")]) },
        { content: emptyContent([textElement("b")]) },
        { content: emptyContent([textElement("c")]) },
      ],
    });
    expect(grow.status).toBe(200);
    const grownRows = await db
      .select()
      .from(slides)
      .where(eq(slides.presentationId, id))
      .orderBy(slides.orderIndex);
    expect(grownRows.map((s) => s.orderIndex)).toEqual([0, 1, 2]);

    // 3 枚 → 1 枚
    const shrink = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      slides: [{ content: emptyContent([textElement("only")]) }],
    });
    expect(shrink.status).toBe(200);
    const shrunkRows = await db.select().from(slides).where(eq(slides.presentationId, id));
    expect(shrunkRows).toHaveLength(1);
  });

  it("P5: rejects malformed slides (transform.position.x as string) with 400", async () => {
    const { id } = await seed();
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, {
      slides: [
        {
          content: {
            elements: [
              {
                id: crypto.randomUUID(),
                type: "text",
                text: "x",
                fontSize: 24,
                fontColor: "#000",
                fontFamily: "Inter",
                fontWeight: "normal",
                textAlign: "left",
                transform: { ...IDENTITY_TRANSFORM, position: { x: "0", y: 0, z: 0 } },
              },
            ],
            background: "#ffffff",
            notes: "",
          },
        },
      ],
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
      slides: [{ content: emptyContent() }],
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

  it("rejects an empty slides array (must have at least 1 slide)", async () => {
    const { id } = await seed();
    const res = await jsonRequest(app, "PUT", `/presentations/${id}`, { slides: [] });
    expect(res.status).toBe(400);
  });
});

describe("GET /presentations/:id", () => {
  it("P6: returns a presentation with slides + null thumbnailUrl when unset", async () => {
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Demo",
      slides: [{ content: emptyContent([textElement("hi")]) }],
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.thumbnailUrl).toBeNull();
    expect(body.slides).toHaveLength(1);
    expect(body.slides[0]?.content.elements).toHaveLength(1);
  });

  it("P6b: returns multi-slide presentation ordered by orderIndex", async () => {
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Multi",
      slides: [
        { content: emptyContent([textElement("first")]) },
        { content: emptyContent([textElement("second")]) },
        { content: emptyContent([textElement("third")]) },
      ],
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    const body = PresentationSchema.parse(await res.json());
    expect(body.slides.map((s) => s.orderIndex)).toEqual([0, 1, 2]);
    const texts = body.slides.map((s) => {
      const first = s.content.elements[0];
      return first?.type === "text" ? first.text : null;
    });
    expect(texts).toEqual(["first", "second", "third"]);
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
  it("P7: returns the singleton presentation list with thumbnailUrl", async () => {
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const first = await jsonRequest(app, "POST", "/presentations", {
      title: "First",
      thumbnailAssetId: thumb.id,
      slides: [{ content: emptyContent() }],
    });
    const firstId = ((await first.json()) as { id: string }).id;
    const second = await jsonRequest(app, "POST", "/presentations", {
      title: "Second",
      slides: [{ content: emptyContent() }],
    });
    const secondId = ((await second.json()) as { id: string }).id;
    const res = await jsonRequest(app, "GET", "/presentations");
    expect(res.status).toBe(200);
    const body = PresentationListResponseSchema.parse(await res.json());
    expect(secondId).toBe(firstId);
    expect(body.presentations.map((p) => p.id)).toEqual([firstId]);
    const firstSummary = body.presentations.find((p) => p.id === firstId);
    expect(firstSummary?.thumbnailUrl).toContain(thumb.id);
  });
});

describe("element shapes (E1〜E3)", () => {
  it("E1: round-trips text + model + image + shape in one slide", async () => {
    const model = await insertAsset(db);
    const image = await insertAsset(db, { mimeType: "image/png" });
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Quartet",
      slides: [
        {
          content: emptyContent([
            textElement("t"),
            modelElement(model.id),
            imageElement(image.id),
            shapeElement(),
          ]),
        },
      ],
    });
    expect(create.status).toBe(201);
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    const body = PresentationSchema.parse(await res.json());
    const types = body.slides[0]?.content.elements.map((e) => e.type);
    expect(types).toEqual(["text", "model", "image", "shape"]);
  });

  it("E1b: GET response fills `src` on image/model elements via storage join", async () => {
    const model = await insertAsset(db);
    const image = await insertAsset(db, { mimeType: "image/png" });
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "WithAssets",
      slides: [{ content: emptyContent([modelElement(model.id), imageElement(image.id)]) }],
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    const body = PresentationSchema.parse(await res.json());
    const els = body.slides[0]?.content.elements ?? [];
    const modelEl = els.find((e) => e.type === "model");
    const imageEl = els.find((e) => e.type === "image");
    expect(modelEl?.type === "model" ? modelEl.src : null).toContain(model.storageKey);
    expect(imageEl?.type === "image" ? imageEl.src : null).toContain(image.storageKey);
  });

  it("E2: rejects an unknown element type", async () => {
    const res = await jsonRequest(app, "POST", "/presentations", {
      title: "Bad",
      slides: [
        {
          content: {
            elements: [
              {
                id: crypto.randomUUID(),
                type: "video",
                transform: IDENTITY_TRANSFORM,
                assetId: crypto.randomUUID(),
              },
            ],
            background: "#ffffff",
            notes: "",
          },
        },
      ],
    });
    expect(res.status).toBe(400);
  });

  it("E3: preserves element order on round-trip", async () => {
    const model = await insertAsset(db);
    const image = await insertAsset(db, { mimeType: "image/png" });
    const els = [imageElement(image.id), textElement("middle"), modelElement(model.id)];
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Order",
      slides: [{ content: emptyContent(els) }],
    });
    const { id } = (await create.json()) as { id: string };
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    const body = PresentationSchema.parse(await res.json());
    expect(body.slides[0]?.content.elements.map((e) => e.id)).toEqual(els.map((e) => e.id));
  });
});

describe("P8: ON DELETE SET NULL on thumbnailAssetId", () => {
  it("dropping the thumbnail asset clears the FK and leaves content untouched", async () => {
    const model = await insertAsset(db);
    const thumb = await insertAsset(db, { mimeType: "image/png" });
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "P8",
      thumbnailAssetId: thumb.id,
      slides: [{ content: emptyContent([textElement("keep me"), modelElement(model.id)]) }],
    });
    const { id } = (await create.json()) as { id: string };
    // Phase α の DELETE /assets を行を直接 DELETE することで模擬する
    await db.delete(assetsTable).where(eq(assetsTable.id, thumb.id));
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.thumbnailUrl).toBeNull();
    expect(body.slides[0]?.content.elements).toHaveLength(2);
  });
});

describe("FIX-C: GET returns 404 when slide rows are absent", () => {
  it("returns 404 (not 500) if slides have been removed out-of-band", async () => {
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Stale",
      slides: [{ content: emptyContent([textElement("hi")]) }],
    });
    const { id } = (await create.json()) as { id: string };
    // 並行 PUT (DELETE→INSERT) の中間や DB の外部操作で slides が消えた状態を模倣
    await db.delete(slides).where(eq(slides.presentationId, id));
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("not_found");
  });
});

describe("FIX-E: GET surfaces a 500 when a content asset has been deleted", () => {
  it("throws internal_error if an image / model assetId no longer resolves", async () => {
    const model = await insertAsset(db);
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Dangling",
      slides: [{ content: emptyContent([modelElement(model.id)]) }],
    });
    const { id } = (await create.json()) as { id: string };
    // assets を直接 DELETE: slides.content.assetId は FK ではなく JSON 上の参照のため宙吊りになる
    await db.delete(assetsTable).where(eq(assetsTable.id, model.id));
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("internal_error");
  });
});

describe("FIX-F: GET normalises legacy slide JSON missing background / notes", () => {
  it("returns sensible defaults when the stored row predates the new schema", async () => {
    // presentation 行は API 経由で作成し、slides 行だけを旧形 (elements のみ) で差し替える
    const create = await jsonRequest(app, "POST", "/presentations", {
      title: "Legacy",
      slides: [{ content: emptyContent([textElement("seed")]) }],
    });
    const { id } = (await create.json()) as { id: string };
    await db.delete(slides).where(eq(slides.presentationId, id));
    await db.execute(
      sql`INSERT INTO slides (presentation_id, order_index, content) VALUES (${id}, 0, ${sql.raw(
        `'${JSON.stringify({ elements: [] })}'::jsonb`,
      )})`,
    );
    const res = await jsonRequest(app, "GET", `/presentations/${id}`);
    expect(res.status).toBe(200);
    const body = PresentationSchema.parse(await res.json());
    expect(body.slides).toHaveLength(1);
    expect(body.slides[0]?.content.background).toBe("#ffffff");
    expect(body.slides[0]?.content.notes).toBe("");
    expect(body.slides[0]?.content.elements).toEqual([]);
  });
});
