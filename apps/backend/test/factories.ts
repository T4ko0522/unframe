import { assets } from "@unframe/contracts/db";
import type { StoredSlideContent, StoredSlideElement } from "@unframe/contracts/api";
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

/** write 用に空の SlideContent を組み立てる test ヘルパ */
export function emptyContent(elements: StoredSlideElement[] = []): StoredSlideContent {
  return { elements, background: "#ffffff", notes: "" };
}

export function textElement(text = "hello"): StoredSlideElement {
  return {
    id: crypto.randomUUID(),
    type: "text",
    transform: IDENTITY_TRANSFORM,
    text,
    fontSize: 24,
    fontColor: "#000000",
    fontFamily: "Inter",
    fontWeight: "normal",
    textAlign: "left",
  };
}

export function modelElement(assetId: string, displayName = "Model"): StoredSlideElement {
  return {
    id: crypto.randomUUID(),
    type: "model",
    transform: IDENTITY_TRANSFORM,
    assetId,
    displayName,
  };
}

export function imageElement(assetId: string): StoredSlideElement {
  return {
    id: crypto.randomUUID(),
    type: "image",
    transform: IDENTITY_TRANSFORM,
    assetId,
  };
}

export function shapeElement(
  overrides: { shape?: "rectangle" | "ellipse" } = {},
): StoredSlideElement {
  return {
    id: crypto.randomUUID(),
    type: "shape",
    transform: IDENTITY_TRANSFORM,
    shape: overrides.shape ?? "rectangle",
    fillColor: "#ffffff",
    strokeColor: "#000000",
    strokeWidth: 1,
  };
}
