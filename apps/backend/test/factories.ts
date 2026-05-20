import { assets } from "@unframe/contracts/db";
import type { SlideContent } from "@unframe/contracts/api";
import type { TestDb } from "./setup-db";

export const IDENTITY_TRANSFORM = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
};

export async function insertAsset(
  db: TestDb,
  overrides: { id?: string; filename?: string; mimeType?: string; sizeBytes?: number } = {},
): Promise<{
  id: string;
  storageKey: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const id = overrides.id ?? crypto.randomUUID();
  const filename = overrides.filename ?? "model.fbx";
  const mimeType = overrides.mimeType ?? "application/octet-stream";
  const sizeBytes = overrides.sizeBytes ?? 4096;
  const extByMime: Record<string, string> = {
    "application/octet-stream": "fbx",
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  };
  const ext = extByMime[mimeType] ?? "bin";
  const storageKey = `assets/${id}.${ext}`;
  await db.insert(assets).values({ id, filename, mimeType, sizeBytes, storageKey });
  return { id, storageKey, filename, mimeType, sizeBytes };
}

export function textElement(text = "hello"): SlideContent["elements"][number] {
  return {
    id: crypto.randomUUID(),
    type: "text",
    transform: IDENTITY_TRANSFORM,
    text,
  };
}

export function modelElement(assetId: string): SlideContent["elements"][number] {
  return {
    id: crypto.randomUUID(),
    type: "model",
    transform: IDENTITY_TRANSFORM,
    assetId,
  };
}

export function imageElement(assetId: string): SlideContent["elements"][number] {
  return {
    id: crypto.randomUUID(),
    type: "image",
    transform: IDENTITY_TRANSFORM,
    assetId,
  };
}
