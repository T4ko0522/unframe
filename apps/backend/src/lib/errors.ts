import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ZodError } from "zod";
import type { ErrorCode, ErrorResponse } from "@unframe/contracts/api";

const STATUS_BY_CODE = {
  validation_error: 400,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  unsupported_media_type: 415,
  internal_error: 500,
} as const satisfies Record<ErrorCode, ContentfulStatusCode>;

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly details?: unknown;
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function errorResponseBody(
  code: ErrorCode,
  message: string,
  details?: unknown,
): ErrorResponse {
  return { error: { code, message, ...(details === undefined ? {} : { details }) } };
}

export function statusForCode(code: ErrorCode): ContentfulStatusCode {
  return STATUS_BY_CODE[code];
}

export function sendError(c: Context, error: ApiError) {
  return c.json(
    errorResponseBody(error.code, error.message, error.details),
    statusForCode(error.code),
  );
}

export function zodIssues(error: ZodError): unknown {
  return error.issues.map((issue) => ({
    path: issue.path,
    message: issue.message,
    code: issue.code,
  }));
}
