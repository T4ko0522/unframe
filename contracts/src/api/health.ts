import { z } from "zod";

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  uptime: z.number().nonnegative(),
  timestamp: z.string().datetime({ offset: true }),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
