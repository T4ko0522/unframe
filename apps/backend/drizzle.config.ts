import { config as loadDotenv } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { z } from "zod";

loadDotenv();

const DrizzleEnv = z.object({
  DIRECT_URL: z.string().min(1, "DIRECT_URL is required for drizzle-kit"),
});

const env = DrizzleEnv.parse(process.env);

export default defineConfig({
  dialect: "postgresql",
  schema: "../../packages/contracts/src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: env.DIRECT_URL },
  casing: "snake_case",
  verbose: true,
  strict: true,
});
