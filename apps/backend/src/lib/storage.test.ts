import { describe, expect, it } from "vitest";
import { createSupabaseStorage } from "./storage";

const config = {
  supabaseUrl: "https://example.supabase.co",
  serviceRoleKey: "test-service-role",
  bucket: "assets",
  signedUploadUrlTtlSeconds: 3600,
};

describe("Storage.getPublicUrl (A7 — multilayer guard)", () => {
  const storage = createSupabaseStorage(config);

  it("constructs a public URL from a valid storageKey", () => {
    const url = storage.getPublicUrl("assets/11111111-1111-4111-8111-111111111111.fbx");
    expect(url).toBe(
      "https://example.supabase.co/storage/v1/object/public/assets/11111111-1111-4111-8111-111111111111.fbx",
    );
  });

  it("rejects path traversal (does not let `..` reach the SDK call)", () => {
    expect(() => storage.getPublicUrl("assets/../etc/passwd")).toThrow();
  });

  it("rejects backslash in the key", () => {
    expect(() =>
      storage.getPublicUrl("assets\\11111111-1111-4111-8111-111111111111.fbx"),
    ).toThrow();
  });

  it("rejects uppercase extension", () => {
    expect(() => storage.getPublicUrl("assets/11111111-1111-4111-8111-111111111111.FBX")).toThrow();
  });
});
