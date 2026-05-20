import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../types";
import type { DB } from "../lib/db";
import { createDb } from "../lib/db";
import type { Storage } from "../lib/storage";
import { createSupabaseStorage } from "../lib/storage";
import { createLogger } from "../lib/logger";

export interface ContextDeps {
  dbFactory: (url: string) => DB;
  storageFactory: (env: AppEnv["Bindings"]) => Storage;
}

const defaultDeps: ContextDeps = {
  dbFactory: (url) => createDb(url),
  storageFactory: (env) =>
    createSupabaseStorage({
      supabaseUrl: env.SUPABASE_URL,
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
      bucket: env.SUPABASE_STORAGE_BUCKET,
      signedUploadUrlTtlSeconds: env.SIGNED_UPLOAD_URL_TTL_SECONDS,
    }),
};

export function contextMiddleware(overrides: Partial<ContextDeps> = {}) {
  const deps = { ...defaultDeps, ...overrides };
  return createMiddleware<AppEnv>(async (c, next) => {
    if (!c.get("db")) c.set("db", deps.dbFactory(c.env.DATABASE_URL));
    if (!c.get("storage")) c.set("storage", deps.storageFactory(c.env));
    if (!c.get("logger")) c.set("logger", createLogger());
    await next();
  });
}
