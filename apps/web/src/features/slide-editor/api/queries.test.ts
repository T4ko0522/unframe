/**
 * Presentation API クライアントのテスト。
 *
 * hook 自体は React Query の薄いラッパで、`fetchPresentation` / `savePresentation` /
 * `createPresentation` がロジックの本体 (URL 組み立て / body 整形 / レスポンス Zod パース /
 * エラー envelope の解釈 / src 剥がし)。ここでは fetch を vi.stubGlobal で差し替えて、
 * 「web から見て contract と整合した呼び出しになっているか」を確認する。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPresentation, fetchPresentation, savePresentation } from "./queries";
import { ApiError } from "./http";
import { createId, identityTransform, type Slide } from "../domain/presentation";

const BASE = "http://api.test";

function makeJsonResponse(body: unknown, init: { status?: number } = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json" },
  });
}

function makeServerSlide(id: string, orderIndex: number, elements: unknown[] = []) {
  return {
    id,
    orderIndex,
    content: { background: "#ffffff", notes: "", elements },
  };
}

function makeServerPresentation(id: string, slidesCount = 1) {
  const slides = Array.from({ length: slidesCount }, (_, i) =>
    makeServerSlide(id.replace(/.$/, String(i)), i),
  );
  return {
    id,
    title: "Demo",
    thumbnailUrl: null,
    slides,
    createdAt: "2026-05-21T10:00:00.000Z",
    updatedAt: "2026-05-21T10:30:00.000Z",
  };
}

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", BASE);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("fetchPresentation", () => {
  it("GET /presentations/:id を呼び、Presentation を web 内部型に詰め替える", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(`${BASE}/presentations/${id}`);
      return makeJsonResponse(makeServerPresentation(id, 2));
    });
    vi.stubGlobal("fetch", fetchSpy);

    const out = await fetchPresentation(id);
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(out.id).toBe(id);
    expect(out.slides).toHaveLength(2);
    // orderIndex は web 内部型から落ちている (配列順=真理)
    expect(Object.keys(out.slides[0] ?? {})).toEqual(["id", "content"]);
  });

  it("orderIndex 昇順に並べてから web 内部型に詰める", async () => {
    const id = "22222222-2222-4222-8222-222222222222";
    const shuffled = {
      ...makeServerPresentation(id, 1),
      slides: [
        makeServerSlide("aaaaaaaa-0000-4000-8000-000000000002", 2),
        makeServerSlide("aaaaaaaa-0000-4000-8000-000000000000", 0),
        makeServerSlide("aaaaaaaa-0000-4000-8000-000000000001", 1),
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => makeJsonResponse(shuffled)),
    );

    const out = await fetchPresentation(id);
    expect(out.slides.map((s) => s.id)).toEqual([
      "aaaaaaaa-0000-4000-8000-000000000000",
      "aaaaaaaa-0000-4000-8000-000000000001",
      "aaaaaaaa-0000-4000-8000-000000000002",
    ]);
  });

  it("404 envelope error を ApiError として throw する", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        makeJsonResponse(
          { error: { code: "not_found", message: "Presentation ... not found" } },
          { status: 404 },
        ),
      ),
    );
    await expect(fetchPresentation("33333333-3333-4333-8333-333333333333")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "not_found",
    });
  });
});

describe("createPresentation", () => {
  it("POST /presentations に title のみで投げて { id } を返す", async () => {
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`${BASE}/presentations`);
      expect(init?.method).toBe("POST");
      const body = JSON.parse(String(init?.body ?? "{}"));
      expect(body).toEqual({ title: "Untitled" });
      return makeJsonResponse({ id: "55555555-5555-4555-8555-555555555555" }, { status: 201 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const out = await createPresentation({ title: "Untitled" });
    expect(out.id).toBe("55555555-5555-4555-8555-555555555555");
  });

  it("validation_error envelope を ApiError として throw する", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        makeJsonResponse(
          { error: { code: "validation_error", message: "Request validation failed" } },
          { status: 400 },
        ),
      ),
    );
    await expect(createPresentation({ title: "" })).rejects.toBeInstanceOf(ApiError);
  });
});

describe("savePresentation", () => {
  it("PUT body の slides[].content.elements から image/model の src を剥がして送る", async () => {
    const id = "66666666-6666-4666-8666-666666666666";
    const slides: Slide[] = [
      {
        id: createId(),
        content: {
          background: "#ffffff",
          notes: "",
          elements: [
            {
              id: createId(),
              type: "model",
              transform: identityTransform(),
              assetId: createId(),
              displayName: "robot.fbx",
              // ↓ read-only。送信時は剥がれる
              src: "blob:http://localhost/abc",
            },
          ],
        },
      },
    ];

    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`${BASE}/presentations/${id}`);
      expect(init?.method).toBe("PUT");
      const body = JSON.parse(String(init?.body ?? "{}"));
      const element = body.slides[0].content.elements[0];
      expect(element.type).toBe("model");
      expect(element).not.toHaveProperty("src");
      return makeJsonResponse(makeServerPresentation(id, 1));
    });
    vi.stubGlobal("fetch", fetchSpy);

    const out = await savePresentation({ id, slides });
    expect(out.id).toBe(id);
  });
});
