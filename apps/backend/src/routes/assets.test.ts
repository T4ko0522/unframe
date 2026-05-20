import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { assets } from "@unframe/contracts/db";
import { InitAssetResponseSchema } from "@unframe/contracts/api";
import { TEST_ENV, createTestApp, jsonRequest } from "../../test/app";
import { createFakeStorage, type FakeStorage } from "../../test/fake-storage";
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

describe("POST /assets/init", () => {
  it("A1: accepts .fbx and creates a pending assets row with a signed upload URL", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "model.fbx",
      contentType: "application/octet-stream",
      sizeBytes: 1024,
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    const parsed = InitAssetResponseSchema.parse(body);
    expect(parsed.storageKey).toMatch(/^assets\/[0-9a-f-]{36}\.fbx$/);
    expect(parsed.uploadUrl).toContain(parsed.storageKey);
    expect(storage.signedUploads).toHaveLength(1);
    const row = await db.select().from(assets).where(eq(assets.id, parsed.assetId));
    expect(row).toHaveLength(1);
    expect(row[0]?.storageKey).toBe(parsed.storageKey);
    expect(row[0]?.mimeType).toBe("application/octet-stream");
  });

  it("A2: PNG upload derives a .png storage extension", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "thumbnail.png",
      contentType: "image/png",
      sizeBytes: 4096,
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    const parsed = InitAssetResponseSchema.parse(body);
    expect(parsed.storageKey).toMatch(/\.png$/);
  });

  it("A2: JPEG upload derives a .jpg storage extension", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "x.jpg",
      contentType: "image/jpeg",
      sizeBytes: 4096,
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    const parsed = InitAssetResponseSchema.parse(body);
    expect(parsed.storageKey).toMatch(/\.jpg$/);
  });

  it("A3: rejects text/plain with 415", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "x.txt",
      contentType: "text/plain",
      sizeBytes: 16,
    });
    expect(res.status).toBe(415);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("unsupported_media_type");
    expect(storage.signedUploads).toHaveLength(0);
  });

  it("A3-bis: rejects application/octet-stream when filename is not .fbx (415)", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "x.bin",
      contentType: "application/octet-stream",
      sizeBytes: 16,
    });
    expect(res.status).toBe(415);
  });

  it("A4: rejects sizeBytes > 50MB with 413 (no bytes are sent)", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "huge.fbx",
      contentType: "application/octet-stream",
      sizeBytes: 50 * 1024 * 1024 + 1,
    });
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("payload_too_large");
    expect(storage.signedUploads).toHaveLength(0);
  });

  it("rejects missing fields with 400", async () => {
    const res = await jsonRequest(app, "POST", "/assets/init", {
      filename: "x.fbx",
    });
    expect(res.status).toBe(400);
  });

  it("rejects non-JSON body with 400", async () => {
    const res = await app.request(
      "/assets/init",
      { method: "POST", body: "not-json", headers: { "content-type": "application/json" } },
      TEST_ENV,
    );
    expect(res.status).toBe(400);
  });
});
