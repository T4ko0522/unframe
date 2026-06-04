/**
 * アセットアップロード API クライアントのテスト。
 *
 * `initAsset` / `uploadToSignedUrl` / `uploadAsset` がロジックの本体
 * (URL 組み立て / body 整形 / レスポンス Zod パース / エラー envelope の解釈)。
 * fetch を vi.stubGlobal で差し替えて「web から見て contract / Supabase signed upload と
 * 整合した呼び出しになっているか」を確認する。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initAsset, uploadAsset, uploadToSignedUrl } from "./assets";

const BASE = "http://api.test";
const ASSET_ID = "3f8a0c0a-1111-4222-8333-444455556666";
const UPLOAD_URL = `https://storage.test/storage/v1/object/upload/sign/assets/${ASSET_ID}.fbx?token=jwt`;
const STORAGE_KEY = `assets/${ASSET_ID}.fbx`;

function makeJsonResponse(body: unknown, init: { status?: number } = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json" },
  });
}

function makeInitResponse() {
  return {
    assetId: ASSET_ID,
    uploadUrl: UPLOAD_URL,
    expiresAt: "2026-05-19T13:00:00.000Z",
    storageKey: STORAGE_KEY,
  };
}

function makeFile(name = "model.fbx", size = 4096): File {
  // File は jsdom/happy-dom で Blob を継承する。size を任意に作るためのスタブ。
  const file = new File([new Uint8Array(size)], name, { type: "" });
  return file;
}

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", BASE);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("initAsset", () => {
  it("POST /assets/init に filename/contentType/sizeBytes を送り、Zod パースして返す", async () => {
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`${BASE}/assets/init`);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        filename: "model.fbx",
        contentType: "application/octet-stream",
        sizeBytes: 4096,
      });
      return makeJsonResponse(makeInitResponse(), { status: 201 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const out = await initAsset({
      filename: "model.fbx",
      contentType: "application/octet-stream",
      sizeBytes: 4096,
    });
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(out.assetId).toBe(ASSET_ID);
    expect(out.uploadUrl).toBe(UPLOAD_URL);
  });

  it("413 envelope error を ApiError として throw する", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        makeJsonResponse(
          { error: { code: "payload_too_large", message: "too big" } },
          { status: 413 },
        ),
      ),
    );
    await expect(
      initAsset({ filename: "x.png", contentType: "image/png", sizeBytes: 1 }),
    ).rejects.toMatchObject({ name: "ApiError", status: 413, code: "payload_too_large" });
  });
});

describe("uploadToSignedUrl", () => {
  it("uploadUrl へ PUT し、body=FormData (cacheControl + ファイル) / x-upsert ヘッダで送る", async () => {
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(UPLOAD_URL);
      expect(init?.method).toBe("PUT");
      expect((init?.headers as Record<string, string>)["x-upsert"]).toBe("false");
      const body = init?.body as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get("cacheControl")).toBe("3600");
      expect(body.get("")).toBeInstanceOf(File);
      // Authorization は付けない (token は URL クエリに含まれる)
      expect((init?.headers as Record<string, string>)["Authorization"]).toBeUndefined();
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await uploadToSignedUrl(UPLOAD_URL, makeFile());
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it("アップロード失敗 (非 2xx) で ApiError を throw する", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("forbidden", { status: 403 })),
    );
    await expect(uploadToSignedUrl(UPLOAD_URL, makeFile())).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
    });
  });
});

describe("uploadAsset", () => {
  it("init → PUT の順で呼び、サーバ採番 assetId を返す", async () => {
    const calls: string[] = [];
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const u = String(input);
      calls.push(u);
      if (u === `${BASE}/assets/init`) return makeJsonResponse(makeInitResponse(), { status: 201 });
      if (u === UPLOAD_URL) return new Response(null, { status: 200 });
      throw new Error(`unexpected fetch: ${u}`);
    });
    vi.stubGlobal("fetch", fetchSpy);

    const out = await uploadAsset(makeFile(), "application/octet-stream");
    expect(calls).toEqual([`${BASE}/assets/init`, UPLOAD_URL]);
    expect(out.assetId).toBe(ASSET_ID);
  });

  it("init が失敗したら PUT は呼ばない", async () => {
    const fetchSpy = vi.fn(async () =>
      makeJsonResponse({ error: { code: "validation_error", message: "bad" } }, { status: 400 }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    await expect(uploadAsset(makeFile(), "application/octet-stream")).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
    });
    expect(fetchSpy).toHaveBeenCalledOnce();
  });
});
