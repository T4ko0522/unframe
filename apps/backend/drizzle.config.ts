import { defineConfig } from "drizzle-kit";
import { loadEnv } from "./src/lib/env";

const { DATABASE_URL } = loadEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "../../packages/contracts/src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: DATABASE_URL },
  casing: "snake_case",
  verbose: true,
  strict: true,
});
