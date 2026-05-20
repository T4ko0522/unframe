import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { schema } from "@unframe/contracts/db";

/**
 * ドライバ非依存の Drizzle DB 型。本番は postgres-js、テストは pglite を使う
 * が、どちらも PgDatabase を継承するので handler は 1 種類で書ける。
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

let cachedClient: { url: string; client: postgres.Sql } | null = null;

/**
 * Worker isolate ごとにキャッシュする postgres-js クライアント。
 *
 * `prepare: false` は必須。Supabase の Supavisor pooler は transaction mode で
 * 動作しており、prepared statement と非互換のため。Workers + Supabase で
 * もっとも踏みやすい footgun (ADR-0002 §8)。
 */
export function createDb(url: string): DB {
  if (!cachedClient || cachedClient.url !== url) {
    cachedClient = { url, client: postgres(url, { prepare: false }) };
  }
  return drizzle(cachedClient.client, { schema, casing: "snake_case" });
}

export function resetDbCache(): void {
  cachedClient = null;
}
