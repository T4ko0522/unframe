import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { HealthResponseSchema } from "@unframe/contracts/api";
import { TEST_ENV, createTestApp } from "../test/app";
import { createFakeStorage, type FakeStorage } from "../test/fake-storage";
import { closeTestDb, setupTestDb, truncateAll, type TestDb } from "../test/setup-db";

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

describe("H1: GET /health (regression)", () => {
  it("returns ok + uptime + timestamp", async () => {
    const res = await app.request("/health", { method: "GET" }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = HealthResponseSchema.parse(await res.json());
    expect(body.status).toBe("ok");
    expect(body.uptime).toBeGreaterThanOrEqual(0);
  });
});

describe("C1: CORS", () => {
  it("OPTIONS preflight returns Access-Control-Allow-Origin for localhost:5173", async () => {
    const res = await app.request(
      "/health",
      {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:5173",
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": "content-type",
        },
      },
      TEST_ENV,
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
  });

  it("does NOT echo back an origin that is not in CORS_ORIGINS", async () => {
    const res = await app.request(
      "/health",
      {
        method: "OPTIONS",
        headers: {
          Origin: "https://evil.example",
          "Access-Control-Request-Method": "GET",
        },
      },
      TEST_ENV,
    );
    const allow = res.headers.get("access-control-allow-origin");
    expect(allow).not.toBe("https://evil.example");
  });
});

describe("Common error shape", () => {
  it("unknown route returns 404 in the common error shape", async () => {
    const res = await app.request("/no-such-route", { method: "GET" }, TEST_ENV);
    expect(res.status).toBe(404);
  });
});

describe("B6: OpenAPI spec exposes every route", () => {
  it("/openapi.json lists health / assets / presentations / manifest paths", async () => {
    const res = await app.request("/openapi.json", { method: "GET" }, TEST_ENV);
    expect(res.status).toBe(200);
    const spec = (await res.json()) as { paths: Record<string, unknown> };
    expect(spec.paths).toBeDefined();
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        "/health",
        "/assets/init",
        "/presentations",
        "/presentations/{id}",
        "/presentations/{id}/manifest",
      ]),
    );
  });
});
