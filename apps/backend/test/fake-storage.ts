import type { Storage } from "../src/lib/storage";

export interface FakeStorageOptions {
  publicBaseUrl?: string;
  uploadBaseUrl?: string;
  /** 決定的にアサートしたいとき、合成する expiresAt を上書きする。 */
  expiresAt?: string;
}

export interface FakeStorage extends Storage {
  readonly signedUploads: Array<{ storageKey: string; contentType: string }>;
}

export function createFakeStorage(opts: FakeStorageOptions = {}): FakeStorage {
  const publicBase = opts.publicBaseUrl ?? "https://example.supabase.co/storage/v1/object/public";
  const uploadBase = opts.uploadBaseUrl ?? "https://example.supabase.co/storage/v1/upload/sign";
  const signedUploads: Array<{ storageKey: string; contentType: string }> = [];

  return {
    signedUploads,
    async createSignedUploadUrl({ storageKey, contentType }) {
      signedUploads.push({ storageKey, contentType });
      return {
        uploadUrl: `${uploadBase}/${storageKey}?token=fake`,
        expiresAt: opts.expiresAt ?? "2026-05-19T13:00:00.000Z",
      };
    },
    getPublicUrl(storageKey) {
      return `${publicBase}/${storageKey}`;
    },
  };
}
