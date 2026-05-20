import { z } from "zod";

export const ErrorCodeSchema = z.enum([
  "validation_error",
  "not_found",
  "conflict",
  "payload_too_large",
  "unsupported_media_type",
  "internal_error",
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
  details: z.unknown().optional(),
});

export const ErrorResponseSchema = z.object({
  error: ErrorBodySchema,
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
