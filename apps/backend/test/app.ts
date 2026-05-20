import { createApp } from "../src/app";
import type { Bindings } from "../src/lib/env";
import type { DB } from "../src/lib/db";
import type { FakeStorage } from "./fake-storage";

export const TEST_ENV: Bindings = {
  DATABASE_URL: "postgres://test/test",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
  SUPABASE_STORAGE_BUCKET: "assets",
  CORS_ORIGINS: "http://localhost:5173,http://localhost:3000",
  SIGNED_UPLOAD_URL_TTL_SECONDS: 3600,
};

export function createTestApp(db: DB, storage: FakeStorage) {
  return createApp({
    deps: {
      dbFactory: () => db,
      storageFactory: () => storage,
    },
  });
}

export async function jsonRequest(
  app: ReturnType<typeof createTestApp>,
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
) {
  const init: RequestInit = {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  return app.request(path, init, TEST_ENV);
}
