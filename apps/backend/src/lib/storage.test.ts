import { describe, expect, it } from "vitest";
import { createSupabaseStorage } from "./storage";

const config = {
  supabaseUrl: "https://example.supabase.co",
  serviceRoleKey: "test-service-role",
  bucket: "assets",
  signedUploadUrlTtlSeconds: 3600,
};

// createSignedUrl の StorageKeySchema バリデーション (A7 — multilayer guard)
// SDK 呼び出し前に throw するため、実際の HTTP 通信なしにテスト可能。
describe("Storage.createSignedUrl (A7 — multilayer guard)", () => {
  const storage = createSupabaseStorage(config);

  it("rejects path traversal (does not let `..` reach the SDK call)", async () => {
    await expect(storage.createSignedUrl("assets/../etc/passwd")).rejects.toThrow();
  });

  it("rejects backslash in the key", async () => {
    await expect(
      storage.createSignedUrl("assets\\11111111-1111-4111-8111-111111111111.fbx"),
    ).rejects.toThrow();
  });

  it("rejects uppercase extension", async () => {
    await expect(
      storage.createSignedUrl("assets/11111111-1111-4111-8111-111111111111.FBX"),
    ).rejects.toThrow();
  });
});
