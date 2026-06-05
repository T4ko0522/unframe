import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  CreatePresentationRequestSchema,
  ErrorResponseSchema,
  PresentationCreatedResponseSchema,
  PresentationListResponseSchema,
  PresentationSchema,
  type PresentationSummary,
  type SlideContent,
  type SlideElement,
  type StoredSlideContent,
  UpdatePresentationRequestSchema,
} from "@unframe/contracts/api";
import { assets, presentations, slides } from "@unframe/contracts/db";
import type { AppEnv } from "../types";
import type { DB } from "../lib/db";
import { ApiError } from "../lib/errors";
import { collectElementAssetIds, verifyAssetsExist } from "../lib/asset-refs";
import type { Storage } from "../lib/storage";

const presentationIdParam = z.object({
  id: z.string().uuid(),
});

const createPresentationRoute = createRoute({
  method: "post",
  path: "/presentations",
  tags: ["presentations"],
  summary: "Create a presentation (title + 1..N slides)",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: CreatePresentationRequestSchema } },
    },
  },
  responses: {
    201: {
      description: "作成成功",
      content: { "application/json": { schema: PresentationCreatedResponseSchema } },
    },
    400: {
      description: "バリデーションエラー / 参照不整合",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
  },
});

const updatePresentationRoute = createRoute({
  method: "put",
  path: "/presentations/{id}",
  tags: ["presentations"],
  summary: "Update a presentation (title / thumbnail / slides 全置換)",
  request: {
    params: presentationIdParam,
    body: {
      required: true,
      content: { "application/json": { schema: UpdatePresentationRequestSchema } },
    },
  },
  responses: {
    200: {
      description: "更新成功",
      content: { "application/json": { schema: PresentationSchema } },
    },
    400: {
      description: "バリデーションエラー",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
    404: {
      description: "存在しない",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
  },
});

const getPresentationRoute = createRoute({
  method: "get",
  path: "/presentations/{id}",
  tags: ["presentations"],
  summary: "Get a single presentation (slides 配列)",
  request: { params: presentationIdParam },
  responses: {
    200: {
      description: "取得成功",
      content: { "application/json": { schema: PresentationSchema } },
    },
    404: {
      description: "存在しない",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
  },
});

const listPresentationsRoute = createRoute({
  method: "get",
  path: "/presentations",
  tags: ["presentations"],
  summary: "List presentations (created_at desc)",
  responses: {
    200: {
      description: "一覧",
      content: { "application/json": { schema: PresentationListResponseSchema } },
    },
  },
});

// slides 省略時に挿入される空 1 枚
const EMPTY_CONTENT: StoredSlideContent = {
  elements: [],
  background: "#ffffff",
  notes: "",
};

interface PresentationHeaderRow {
  id: string;
  title: string;
  thumbnailAssetId: string | null;
  createdAt: Date;
  updatedAt: Date;
  thumbnailStorageKey: string | null;
}

interface SlideRow {
  id: string;
  orderIndex: number;
  content: StoredSlideContent;
}

async function loadPresentationHeader(db: DB, id: string): Promise<PresentationHeaderRow | null> {
  const rows = await db
    .select({
      id: presentations.id,
      title: presentations.title,
      thumbnailAssetId: presentations.thumbnailAssetId,
      createdAt: presentations.createdAt,
      updatedAt: presentations.updatedAt,
      thumbnailStorageKey: assets.storageKey,
    })
    .from(presentations)
    .leftJoin(assets, eq(assets.id, presentations.thumbnailAssetId))
    .where(eq(presentations.id, id))
    .limit(1);
  return rows[0] ?? null;
}

async function loadSlideRows(db: DB, presentationId: string): Promise<SlideRow[]> {
  return await db
    .select({
      id: slides.id,
      orderIndex: slides.orderIndex,
      content: slides.content,
    })
    .from(slides)
    .where(eq(slides.presentationId, presentationId))
    .orderBy(asc(slides.orderIndex));
}

async function loadSingletonPresentationId(db: DB): Promise<string | null> {
  const [existing] = await db
    .select({ id: presentations.id })
    .from(presentations)
    .orderBy(asc(presentations.createdAt))
    .limit(1);
  return existing?.id ?? null;
}

/** 全 stored slides の image / model 要素に `src` を埋めて response 用 slides を作る */
async function expandSlidesForResponse(
  db: DB,
  storage: Storage,
  slideRows: SlideRow[],
): Promise<Array<{ id: string; orderIndex: number; content: SlideContent }>> {
  const allAssetIds = new Set<string>();
  for (const s of slideRows) {
    for (const a of collectElementAssetIds(s.content)) allAssetIds.add(a);
  }
  const assetRows =
    allAssetIds.size === 0
      ? []
      : await db
          .select({ id: assets.id, storageKey: assets.storageKey })
          .from(assets)
          .where(inArray(assets.id, Array.from(allAssetIds)));
  const urlById = new Map<string, string>(
    await Promise.all(
      assetRows.map(async (a) => [a.id, await storage.createSignedUrl(a.storageKey)] as const),
    ),
  );

  return slideRows.map((s) => ({
    id: s.id,
    orderIndex: s.orderIndex,
    content: {
      // 旧 schema (background/notes 未導入) で書かれた行を読んでも response 契約を満たすよう fallback
      background: s.content.background ?? "#ffffff",
      notes: s.content.notes ?? "",
      elements: s.content.elements.map((el): SlideElement => {
        if (el.type === "image" || el.type === "model") {
          const src = urlById.get(el.assetId);
          if (src === undefined) {
            throw new ApiError(
              "internal_error",
              `Asset ${el.assetId} referenced by slide ${s.id} no longer exists`,
            );
          }
          return { ...el, src };
        }
        return el;
      }),
    },
  }));
}

async function presentationResponse(
  header: PresentationHeaderRow,
  slideList: Array<{ id: string; orderIndex: number; content: SlideContent }>,
  storage: Storage,
) {
  return {
    id: header.id,
    title: header.title,
    thumbnailUrl: header.thumbnailStorageKey
      ? await storage.createSignedUrl(header.thumbnailStorageKey)
      : null,
    slides: slideList,
    createdAt: header.createdAt.toISOString(),
    updatedAt: header.updatedAt.toISOString(),
  };
}

export const presentationsApp = new OpenAPIHono<AppEnv>()
  .openapi(createPresentationRoute, async (c) => {
    const body = c.req.valid("json");
    const db = c.get("db");

    const existingId = await loadSingletonPresentationId(db);
    if (existingId) return c.json({ id: existingId }, 201);

    const slidesInput = body.slides ?? [{ content: EMPTY_CONTENT }];

    const assetIds: string[] = [];
    for (const s of slidesInput) assetIds.push(...collectElementAssetIds(s.content));
    if (body.thumbnailAssetId) assetIds.push(body.thumbnailAssetId);
    await verifyAssetsExist(db, assetIds, "slides[].content.elements[].assetId / thumbnailAssetId");

    const presentationId = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: presentations.id })
        .from(presentations)
        .orderBy(asc(presentations.createdAt))
        .limit(1);
      if (existing) return existing.id;

      const [pres] = await tx
        .insert(presentations)
        .values({
          title: body.title,
          thumbnailAssetId: body.thumbnailAssetId ?? null,
        })
        .returning({ id: presentations.id });
      if (!pres) throw new ApiError("internal_error", "Failed to insert presentation");
      await tx.insert(slides).values(
        slidesInput.map((s, i) => ({
          presentationId: pres.id,
          orderIndex: i,
          content: s.content,
        })),
      );
      return pres.id;
    });

    return c.json({ id: presentationId }, 201);
  })
  .openapi(updatePresentationRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const db = c.get("db");
    const storage = c.get("storage");

    const existing = await loadPresentationHeader(db, id);
    if (!existing) throw new ApiError("not_found", `Presentation ${id} not found`);

    const assetIds: string[] = [];
    if (body.slides) {
      for (const s of body.slides) assetIds.push(...collectElementAssetIds(s.content));
    }
    if (body.thumbnailAssetId) assetIds.push(body.thumbnailAssetId);
    await verifyAssetsExist(db, assetIds, "slides[].content.elements[].assetId / thumbnailAssetId");

    await db.transaction(async (tx) => {
      const presentationPatch: {
        title?: string;
        thumbnailAssetId?: string | null;
        updatedAt: Date;
      } = {
        updatedAt: new Date(),
      };
      if (body.title !== undefined) presentationPatch.title = body.title;
      if (body.thumbnailAssetId !== undefined)
        presentationPatch.thumbnailAssetId = body.thumbnailAssetId;
      await tx.update(presentations).set(presentationPatch).where(eq(presentations.id, id));

      if (body.slides !== undefined) {
        // 全置換: 既存 slides を全削除 → 新 slides を 0..N-1 で再挿入
        await tx.delete(slides).where(eq(slides.presentationId, id));
        await tx.insert(slides).values(
          body.slides.map((s, i) => ({
            presentationId: id,
            orderIndex: i,
            content: s.content,
          })),
        );
      }
    });

    const header = await loadPresentationHeader(db, id);
    if (!header) throw new ApiError("internal_error", "Presentation vanished mid-update");
    const slideRows = await loadSlideRows(db, id);
    if (slideRows.length === 0)
      throw new ApiError("internal_error", `Presentation ${id} has no slides after update`);
    const expanded = await expandSlidesForResponse(db, storage, slideRows);
    return c.json(await presentationResponse(header, expanded, storage), 200);
  })
  .openapi(getPresentationRoute, async (c) => {
    const { id } = c.req.valid("param");
    const db = c.get("db");
    const storage = c.get("storage");
    const header = await loadPresentationHeader(db, id);
    if (!header) throw new ApiError("not_found", `Presentation ${id} not found`);
    const slideRows = await loadSlideRows(db, id);
    // 並行 PUT (DELETE→INSERT) の中間状態を観測した場合も同じ経路で 404 にする
    if (slideRows.length === 0) throw new ApiError("not_found", `Presentation ${id} not found`);
    const expanded = await expandSlidesForResponse(db, storage, slideRows);
    return c.json(await presentationResponse(header, expanded, storage), 200);
  })
  .openapi(listPresentationsRoute, async (c) => {
    const db = c.get("db");
    const storage = c.get("storage");
    const rows = await db
      .select({
        id: presentations.id,
        title: presentations.title,
        createdAt: presentations.createdAt,
        updatedAt: presentations.updatedAt,
        thumbnailStorageKey: assets.storageKey,
      })
      .from(presentations)
      .leftJoin(assets, eq(assets.id, presentations.thumbnailAssetId))
      .orderBy(desc(presentations.createdAt));
    const list: PresentationSummary[] = await Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        title: r.title,
        thumbnailUrl: r.thumbnailStorageKey
          ? await storage.createSignedUrl(r.thumbnailStorageKey)
          : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    );
    return c.json({ presentations: list }, 200);
  });
