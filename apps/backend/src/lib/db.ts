import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { schema } from "@unframe/contracts/db";

/**
 * ドライバ非依存の Drizzle DB 型。本番は postgres-js、テストは pglite を使う
 * が、どちらも PgDatabase を継承するので handler は 1 種類で書ける。
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * リクエストごとに postgres-js クライアントを生成する。
 *
 * Cloudflare Workers では I/O オブジェクト (TCP socket / streams) を request handler
 * を跨いで共有できない (「Cannot perform I/O on behalf of a different request」)。
 * postgres-js の socket も例外ではないので、module-level キャッシュは禁忌。
 * 接続は Supabase の Supavisor pooler (transaction mode / port 6543) を経由するので
 * 短命接続の作り捨てで問題ない。
 *
 * `prepare: false` は必須。Supabase の Supavisor pooler は prepared statement と
 * 非互換のため (ADR-0002 §8)。
 */
export function createDb(url: string): DB {
  const client = postgres(url, { prepare: false, max: 1 });
  return drizzle(client, { schema, casing: "snake_case" });
}

export function resetDbCache(): void {
  // モジュールレベルのキャッシュは持たなくなったため no-op。
  // 既存のテスト互換のためエクスポートは残す。
}
