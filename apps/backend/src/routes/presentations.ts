import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  CreatePresentationRequestSchema,
  ErrorResponseSchema,
  PresentationCreatedResponseSchema,
  PresentationListResponseSchema,
  PresentationSchema,
  type PresentationSummary,
  UpdatePresentationRequestSchema,
  type SlideContent,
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
  summary: "Create a presentation (title + single slide)",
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
  summary: "Update a presentation (title / thumbnail / slide content)",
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
  summary: "Get a single presentation",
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

interface PresentationRow {
  id: string;
  title: string;
  thumbnailAssetId: string | null;
  createdAt: Date;
  updatedAt: Date;
  thumbnailStorageKey: string | null;
}

interface PresentationWithSlide extends PresentationRow {
  slideId: string;
  slideOrderIndex: number;
  slideContent: SlideContent;
}

async function loadPresentationWithSlide(
  db: DB,
  id: string,
): Promise<PresentationWithSlide | null> {
  const rows = await db
    .select({
      id: presentations.id,
      title: presentations.title,
      thumbnailAssetId: presentations.thumbnailAssetId,
      createdAt: presentations.createdAt,
      updatedAt: presentations.updatedAt,
      thumbnailStorageKey: assets.storageKey,
      slideId: slides.id,
      slideOrderIndex: slides.orderIndex,
      slideContent: slides.content,
    })
    .from(presentations)
    .leftJoin(assets, eq(assets.id, presentations.thumbnailAssetId))
    .innerJoin(slides, eq(slides.presentationId, presentations.id))
    .where(eq(presentations.id, id))
    .orderBy(slides.orderIndex)
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    thumbnailAssetId: row.thumbnailAssetId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    thumbnailStorageKey: row.thumbnailStorageKey,
    slideId: row.slideId,
    slideOrderIndex: row.slideOrderIndex,
    slideContent: row.slideContent,
  };
}

function presentationResponse(row: PresentationWithSlide, storage: Storage) {
  return {
    id: row.id,
    title: row.title,
    thumbnailUrl: row.thumbnailStorageKey ? storage.getPublicUrl(row.thumbnailStorageKey) : null,
    slide: {
      id: row.slideId,
      orderIndex: row.slideOrderIndex,
      content: row.slideContent,
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const presentationsApp = new OpenAPIHono<AppEnv>()
  .openapi(createPresentationRoute, async (c) => {
    const body = c.req.valid("json");
    const db = c.get("db");
    const storage = c.get("storage");

    const assetIds = collectElementAssetIds(body.slide.content);
    if (body.thumbnailAssetId) assetIds.push(body.thumbnailAssetId);
    await verifyAssetsExist(db, assetIds, "slide.content.elements[].assetId / thumbnailAssetId");

    const presentationId = await db.transaction(async (tx) => {
      const [pres] = await tx
        .insert(presentations)
        .values({
          title: body.title,
          thumbnailAssetId: body.thumbnailAssetId ?? null,
        })
        .returning({ id: presentations.id });
      if (!pres) throw new ApiError("internal_error", "Failed to insert presentation");
      await tx.insert(slides).values({
        presentationId: pres.id,
        orderIndex: 0,
        content: body.slide.content,
      });
      return pres.id;
    });

    void storage; // not used in 201 response; kept for symmetry
    return c.json({ id: presentationId }, 201);
  })
  .openapi(updatePresentationRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const db = c.get("db");
    const storage = c.get("storage");

    const existing = await loadPresentationWithSlide(db, id);
    if (!existing) throw new ApiError("not_found", `Presentation ${id} not found`);

    const assetIds: string[] = [];
    if (body.content) assetIds.push(...collectElementAssetIds(body.content));
    if (body.thumbnailAssetId) assetIds.push(body.thumbnailAssetId);
    await verifyAssetsExist(db, assetIds, "content.elements[].assetId / thumbnailAssetId");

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

      if (body.content !== undefined) {
        await tx
          .update(slides)
          .set({ content: body.content, updatedAt: new Date() })
          .where(eq(slides.id, existing.slideId));
      }
    });

    const updated = await loadPresentationWithSlide(db, id);
    if (!updated) throw new ApiError("internal_error", "Presentation vanished mid-update");
    return c.json(presentationResponse(updated, storage), 200);
  })
  .openapi(getPresentationRoute, async (c) => {
    const { id } = c.req.valid("param");
    const db = c.get("db");
    const storage = c.get("storage");
    const row = await loadPresentationWithSlide(db, id);
    if (!row) throw new ApiError("not_found", `Presentation ${id} not found`);
    return c.json(presentationResponse(row, storage), 200);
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
    const list: PresentationSummary[] = rows.map((r) => ({
      id: r.id,
      title: r.title,
      thumbnailUrl: r.thumbnailStorageKey ? storage.getPublicUrl(r.thumbnailStorageKey) : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
    return c.json({ presentations: list }, 200);
  });
