import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SUPABASE_URL: z.string().url("SUPABASE_URL must be a URL"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, "SUPABASE_SERVICE_ROLE_KEY is required"),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default("assets"),
  CORS_ORIGINS: z.string().default("http://localhost:5173,http://localhost:3000"),
  SIGNED_UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
});

export type Bindings = z.infer<typeof EnvSchema>;

export function parseEnv(raw: Record<string, unknown>): Bindings {
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid Worker environment:\n${message}`);
  }
  return result.data;
}

export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
