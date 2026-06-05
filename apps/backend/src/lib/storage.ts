import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { StorageKeySchema } from "@unframe/contracts/api";

export interface CreateSignedUploadUrlInput {
  storageKey: string;
  contentType: string;
}

export interface CreateSignedUploadUrlOutput {
  uploadUrl: string;
  expiresAt: string;
}

export interface Storage {
  createSignedUploadUrl(input: CreateSignedUploadUrlInput): Promise<CreateSignedUploadUrlOutput>;
  /** Private バケット用: 閲覧用 signed URL を生成する */
  createSignedUrl(storageKey: string): Promise<string>;
}

export interface SupabaseStorageConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
  signedUploadUrlTtlSeconds: number;
}

function splitStorageKey(storageKey: string): { bucket: string; path: string } {
  StorageKeySchema.parse(storageKey);
  const slash = storageKey.indexOf("/");
  return { bucket: storageKey.slice(0, slash), path: storageKey.slice(slash + 1) };
}

/**
 * Supabase Storage SDK の薄いラッパ。
 *
 * - `storageKey` は常に `<bucket>/<path-in-bucket>` の形式で、SDK 呼び出し
 *   直前に StorageKeySchema で再検証する (多層防御 / ADR-0001 受入条件 A7)。
 * - Public URL は SUPABASE_URL から直接組み立てる (SDK 呼び出しなし)。
 *   GET /manifest を軽く保つため。
 */
export function createSupabaseStorage(config: SupabaseStorageConfig): Storage {
  let client: SupabaseClient | null = null;
  const getClient = (): SupabaseClient => {
    if (!client) {
      client = createClient(config.supabaseUrl, config.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    return client;
  };

  return {
    async createSignedUploadUrl({ storageKey, contentType: _contentType }) {
      const { bucket, path } = splitStorageKey(storageKey);
      const sdk = getClient();
      const { data, error } = await sdk.storage.from(bucket).createSignedUploadUrl(path);
      if (error || !data) {
        throw new Error(`Failed to create signed upload URL: ${error?.message ?? "no data"}`);
      }
      const expiresAt = new Date(
        Date.now() + config.signedUploadUrlTtlSeconds * 1000,
      ).toISOString();
      return { uploadUrl: data.signedUrl, expiresAt };
    },
    async createSignedUrl(storageKey) {
      const { bucket, path } = splitStorageKey(storageKey);
      const sdk = getClient();
      const { data, error } = await sdk.storage
        .from(bucket)
        .createSignedUrl(path, config.signedUploadUrlTtlSeconds);
      if (error || !data) {
        throw new Error(`Failed to create signed URL: ${error?.message ?? "no data"}`);
      }
      return data.signedUrl;
    },
  };
}
