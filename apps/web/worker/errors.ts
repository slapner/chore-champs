import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ApiError } from "../shared/contract.ts";

/** Thrown anywhere in a handler; app.onError turns it into an ApiError body. */
export class ApiFail extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;
  constructor(status: ContentfulStatusCode, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
  body(): ApiError {
    return this.message && this.message !== this.code ? { error: this.code, message: this.message } : { error: this.code };
  }
}

export const badRequest = (message?: string) => new ApiFail(400, "bad_request", message);
export const notFound = (message?: string) => new ApiFail(404, "not_found", message);
export const unauthorized = () => new ApiFail(401, "unauthorized");
export const forbidden = () => new ApiFail(403, "forbidden", "Devices are read-only");
