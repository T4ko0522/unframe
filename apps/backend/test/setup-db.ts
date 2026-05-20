import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { schema } from "@unframe/contracts/db";

const MIGRATIONS_DIR = path.resolve(__dirname, "..", "drizzle");

export type TestDb = ReturnType<typeof drizzle<typeof schema>> & {
  __raw: PGlite;
};

const JournalSchema = {
  parse(raw: unknown): { entries: Array<{ idx: number; tag: string }> } {
    if (typeof raw !== "object" || raw === null || !("entries" in raw)) {
      throw new Error("drizzle _journal.json is malformed");
    }
    return raw as { entries: Array<{ idx: number; tag: string }> };
  },
};

/**
 * drizzle の `meta/_journal.json` を読み、test setup が新規 migration を
 * 自動で拾えるようにする。ファイル名はランダム形容詞付きで生成されるため、
 * ハードコードしてはいけない。
 */
async function loadMigrationSql(): Promise<string[]> {
  const journalRaw = JSON.parse(
    await readFile(path.join(MIGRATIONS_DIR, "meta", "_journal.json"), "utf8"),
  );
  const journal = JournalSchema.parse(journalRaw);
  const ordered = [...journal.entries].sort((a, b) => a.idx - b.idx);
  const parts: string[] = [];
  for (const entry of ordered) {
    parts.push(await readFile(path.join(MIGRATIONS_DIR, `${entry.tag}.sql`), "utf8"));
  }
  return parts;
}

export async function setupTestDb(): Promise<TestDb> {
  const pg = new PGlite();
  const db = drizzle(pg, { schema, casing: "snake_case" }) as TestDb;
  (db as { __raw: PGlite }).__raw = pg;

  // pglite は Postgres 16 ベースで gen_random_uuid() が core に入っている
  // (pgcrypto extension 不要)。migration SQL はそのまま流せる。

  const sqlChunks = await loadMigrationSql();
  for (const chunk of sqlChunks) {
    // Drizzle migration は `--> statement-breakpoint` を文区切りに使う。
    const statements = chunk
      .split(/-->\s*statement-breakpoint/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      await db.execute(sql.raw(stmt));
    }
  }

  return db;
}

export async function truncateAll(db: TestDb): Promise<void> {
  await db.execute(sql`TRUNCATE TABLE slides, presentations, assets RESTART IDENTITY CASCADE`);
}

export async function closeTestDb(db: TestDb): Promise<void> {
  await db.__raw.close();
}
