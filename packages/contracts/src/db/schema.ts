import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { StoredSlideContent } from "../api/slide-content";

export const assets = pgTable("assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  storageKey: text("storage_key").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});

export type Asset = typeof assets.$inferSelect;
export type NewAsset = typeof assets.$inferInsert;

export const presentations = pgTable(
  "presentations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    singletonKey: integer("singleton_key").default(1).notNull(),
    title: text("title").notNull(),
    thumbnailAssetId: uuid("thumbnail_asset_id").references(() => assets.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  },
  (table) => ({
    singleton: unique("presentations_singleton_uq").on(table.singletonKey),
    singletonKeyIsOne: check("presentations_singleton_key_is_one", sql`${table.singletonKey} = 1`),
  }),
);

export type Presentation = typeof presentations.$inferSelect;
export type NewPresentation = typeof presentations.$inferInsert;

export const slides = pgTable(
  "slides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull().default(0),
    content: jsonb("content").$type<StoredSlideContent>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  },
  (table) => ({
    presentationOrder: unique("slides_presentation_order_uq").on(
      table.presentationId,
      table.orderIndex,
    ),
    orderIndexNonNegative: check("slides_order_index_nonneg", sql`${table.orderIndex} >= 0`),
  }),
);

export type Slide = typeof slides.$inferSelect;
export type NewSlide = typeof slides.$inferInsert;
