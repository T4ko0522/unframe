import { describe, expect, it } from "vitest";
import {
  ALLOWED_ASSET_MIME_TYPES,
  AllowedAssetMimeSchema,
  InitAssetRequestSchema,
  InitAssetResponseSchema,
  MAX_ASSET_SIZE_BYTES,
  StorageKeySchema,
} from "./assets";

describe("AllowedAssetMimeSchema", () => {
  it("accepts every MIME in the allowlist", () => {
    for (const mime of ALLOWED_ASSET_MIME_TYPES) {
      expect(AllowedAssetMimeSchema.safeParse(mime).success).toBe(true);
    }
  });

  it("rejects text/plain", () => {
    expect(AllowedAssetMimeSchema.safeParse("text/plain").success).toBe(false);
  });
});

describe("InitAssetRequestSchema", () => {
  const base = {
    filename: "model.fbx",
    contentType: "application/octet-stream" as const,
    sizeBytes: 1024,
  };

  it("accepts a typical .fbx upload request", () => {
    expect(InitAssetRequestSchema.safeParse(base).success).toBe(true);
  });

  it("accepts a PNG upload request", () => {
    expect(
      InitAssetRequestSchema.safeParse({ ...base, filename: "x.png", contentType: "image/png" })
        .success,
    ).toBe(true);
  });

  it("rejects an unknown contentType (A3 — 415 case)", () => {
    const result = InitAssetRequestSchema.safeParse({ ...base, contentType: "text/plain" });
    expect(result.success).toBe(false);
  });

  it("rejects sizeBytes > 50MB (A4 — 413 case)", () => {
    const result = InitAssetRequestSchema.safeParse({
      ...base,
      sizeBytes: MAX_ASSET_SIZE_BYTES + 1,
    });
    expect(result.success).toBe(false);
  });

  it("accepts sizeBytes exactly at the 50MB boundary", () => {
    const result = InitAssetRequestSchema.safeParse({ ...base, sizeBytes: MAX_ASSET_SIZE_BYTES });
    expect(result.success).toBe(true);
  });

  it("rejects sizeBytes <= 0", () => {
    expect(InitAssetRequestSchema.safeParse({ ...base, sizeBytes: 0 }).success).toBe(false);
    expect(InitAssetRequestSchema.safeParse({ ...base, sizeBytes: -1 }).success).toBe(false);
  });

  it("rejects empty filename", () => {
    expect(InitAssetRequestSchema.safeParse({ ...base, filename: "" }).success).toBe(false);
  });
});

describe("StorageKeySchema", () => {
  it("accepts a lowercase-extension key", () => {
    const result = StorageKeySchema.safeParse("assets/55555555-5555-4555-8555-555555555555.fbx");
    expect(result.success).toBe(true);
  });

  it("rejects path traversal", () => {
    expect(StorageKeySchema.safeParse("assets/../etc/passwd").success).toBe(false);
  });

  it("rejects backslash", () => {
    expect(
      StorageKeySchema.safeParse("assets\\55555555-5555-4555-8555-555555555555.fbx").success,
    ).toBe(false);
  });

  it("rejects uppercase extension", () => {
    expect(
      StorageKeySchema.safeParse("assets/55555555-5555-4555-8555-555555555555.FBX").success,
    ).toBe(false);
  });

  it("rejects missing extension", () => {
    expect(StorageKeySchema.safeParse("assets/55555555-5555-4555-8555-555555555555").success).toBe(
      false,
    );
  });
});

describe("InitAssetResponseSchema", () => {
  it("accepts a fully-formed response", () => {
    const result = InitAssetResponseSchema.safeParse({
      assetId: "55555555-5555-4555-8555-555555555555",
      uploadUrl: "https://example.supabase.co/storage/v1/upload/sign/assets/foo",
      expiresAt: "2026-05-19T12:00:00.000Z",
      storageKey: "assets/55555555-5555-4555-8555-555555555555.fbx",
    });
    expect(result.success).toBe(true);
  });
});
