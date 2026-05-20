import { inArray } from "drizzle-orm";
import type { SlideContent } from "@unframe/contracts/api";
import { assets } from "@unframe/contracts/db";
import type { DB } from "./db";
import { ApiError } from "./errors";

/**
 * SlideContent を走査して、model / image 要素が参照する assetId を全て集める。
 * text 要素は assetId を持たない。
 */
export function collectElementAssetIds(content: SlideContent): string[] {
  const ids: string[] = [];
  for (const el of content.elements) {
    if (el.type === "model" || el.type === "image") ids.push(el.assetId);
  }
  return ids;
}

/**
 * `ids` のいずれかが `assets` 表に存在しなければ ApiError("validation_error",
 * 400) を投げる。書き込みと同一トランザクションで呼ぶ前提 (書き込み対象の
 * 行集合と一致させるため / ADR-0001 P2)。
 */
export async function verifyAssetsExist(
  db: DB,
  ids: readonly string[],
  fieldHint: string,
): Promise<void> {
  if (ids.length === 0) return;
  const unique = Array.from(new Set(ids));
  const rows = await db.select({ id: assets.id }).from(assets).where(inArray(assets.id, unique));
  const found = new Set(rows.map((r) => r.id));
  const missing = unique.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new ApiError("validation_error", `Unknown asset(s) referenced by ${fieldHint}`, {
      field: fieldHint,
      missing,
    });
  }
}
