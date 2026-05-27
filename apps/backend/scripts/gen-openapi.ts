import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app";
import type { Bindings } from "../src/lib/env";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const outPath = join(repoRoot, "docs", "api", "openapi.json");

// OpenAPI 生成は HTTP リクエストを通すため env が必要だが、
// /openapi.json ハンドラは DB / Storage を一切叩かないので
// 値が本物である必要はない (URL バリデーションだけ通れば良い)。
const dummyEnv: Bindings = {
  DATABASE_URL: "postgres://placeholder:placeholder@localhost:5432/placeholder",
  SUPABASE_URL: "https://placeholder.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "placeholder",
  SUPABASE_STORAGE_BUCKET: "assets",
  CORS_ORIGINS: "http://localhost:5173",
  SIGNED_UPLOAD_URL_TTL_SECONDS: 3600,
};

async function generate(): Promise<string> {
  const app = createApp();
  const res = await app.request("/openapi.json", { method: "GET" }, dummyEnv);
  if (!res.ok) {
    throw new Error(`Failed to generate OpenAPI spec (HTTP ${res.status})`);
  }
  const spec = await res.json();
  return `${JSON.stringify(spec, null, 2)}\n`;
}

async function main(): Promise<void> {
  const formatted = await generate();
  const isCheck = process.argv.includes("--check");

  if (isCheck) {
    if (!existsSync(outPath)) {
      console.error(
        `[openapi:check] ${outPath} does not exist. Run \`pnpm --filter @unframe/backend openapi:gen\` first.`,
      );
      process.exit(1);
    }
    const existing = readFileSync(outPath, "utf-8");
    if (existing !== formatted) {
      console.error(
        `[openapi:check] OpenAPI spec drift detected at ${outPath}.\n` +
          `Run \`pnpm --filter @unframe/backend openapi:gen\` to update the committed spec.`,
      );
      process.exit(1);
    }
    console.log(`[openapi:check] ${outPath} is up-to-date.`);
    return;
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, formatted, "utf-8");
  console.log(`[openapi:gen] Wrote ${outPath}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
