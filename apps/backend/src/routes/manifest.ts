import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  ErrorResponseSchema,
  GetManifestResponseSchema,
  type ManifestAsset,
  type ManifestElement,
} from "@unframe/contracts/api";
import { assets, presentations, slides } from "@unframe/contracts/db";
import type { AppEnv } from "../types";
import { ApiError } from "../lib/errors";
import { collectElementAssetIds } from "../lib/asset-refs";

const manifestParam = z.object({ id: z.string().uuid() });

const manifestRoute = createRoute({
  method: "get",
  path: "/presentations/{id}/manifest",
  tags: ["manifest"],
  summary: "MR が消費する統合マニフェスト",
  description:
    "プレゼンの全スライド・全要素を返す。model / image 要素は assetId が解決済みの asset オブジェクト" +
    "(url / mimeType / sizeBytes / filename) に展開される。",
  request: { params: manifestParam },
  responses: {
    200: {
      description: "取得成功",
      content: { "application/json": { schema: GetManifestResponseSchema } },
    },
    404: {
      description: "存在しない",
      content: { "application/json": { schema: ErrorResponseSchema } },
    },
  },
});

export const manifestApp = new OpenAPIHono<AppEnv>().openapi(manifestRoute, async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("db");
  const storage = c.get("storage");

  const [presRow] = await db
    .select({
      id: presentations.id,
      title: presentations.title,
      updatedAt: presentations.updatedAt,
    })
    .from(presentations)
    .where(eq(presentations.id, id))
    .limit(1);
  if (!presRow) throw new ApiError("not_found", `Presentation ${id} not found`);

  const slideRows = await db
    .select({
      id: slides.id,
      orderIndex: slides.orderIndex,
      content: slides.content,
      updatedAt: slides.updatedAt,
    })
    .from(slides)
    .where(eq(slides.presentationId, id))
    .orderBy(asc(slides.orderIndex));

  const allAssetIds = new Set<string>();
  for (const s of slideRows) for (const a of collectElementAssetIds(s.content)) allAssetIds.add(a);

  const assetRows =
    allAssetIds.size === 0
      ? []
      : await db
          .select({
            id: assets.id,
            filename: assets.filename,
            mimeType: assets.mimeType,
            sizeBytes: assets.sizeBytes,
            storageKey: assets.storageKey,
          })
          .from(assets)
          .where(inArray(assets.id, Array.from(allAssetIds)));

  const assetById = new Map<string, ManifestAsset>(
    await Promise.all(
      assetRows.map(
        async (a) =>
          [
            a.id,
            {
              assetId: a.id,
              url: await storage.createSignedUrl(a.storageKey),
              filename: a.filename,
              mimeType: a.mimeType,
              sizeBytes: a.sizeBytes,
            } satisfies ManifestAsset,
          ] as const,
      ),
    ),
  );

  let latestUpdate = presRow.updatedAt;
  const manifestSlides = slideRows.map((s) => {
    if (s.updatedAt > latestUpdate) latestUpdate = s.updatedAt;
    const elements: ManifestElement[] = s.content.elements.map((el): ManifestElement => {
      if (el.type === "text") {
        return { type: "text", id: el.id, transform: el.transform, text: el.text };
      }
      if (el.type === "shape") {
        return {
          type: "shape",
          id: el.id,
          transform: el.transform,
          shape: el.shape,
          fillColor: el.fillColor,
          strokeColor: el.strokeColor,
          strokeWidth: el.strokeWidth,
        };
      }
      const resolved = assetById.get(el.assetId);
      if (!resolved) {
        throw new ApiError(
          "internal_error",
          `Asset ${el.assetId} referenced by slide ${s.id} no longer exists`,
        );
      }
      return { type: el.type, id: el.id, transform: el.transform, asset: resolved };
    });
    return { id: s.id, orderIndex: s.orderIndex, elements };
  });

  return c.json(
    {
      presentationId: presRow.id,
      title: presRow.title,
      slides: manifestSlides,
      updatedAt: latestUpdate.toISOString(),
    },
    200,
  );
});
