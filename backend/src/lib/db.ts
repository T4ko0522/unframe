import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { schema } from "@unframe/contracts/db";
import { env } from "./env";

const queryClient = postgres(env.DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
});

export const db = drizzle(queryClient, { schema, casing: "snake_case" });
export type DB = typeof db;
