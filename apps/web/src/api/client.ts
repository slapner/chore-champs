import type { ApiError as ApiErrorBody } from "../../shared/contract";

/** Thrown by `api()` for any non-2xx response, network failure or non-JSON body. */
export class ApiFailure extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message || code);
    this.name = "ApiFailure";
    this.status = status;
    this.code = code;
  }
}

export interface ApiOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** When true a 401 is returned to the caller as an ApiFailure instead of locking the app. */
  noAuthRedirect?: boolean;
  signal?: AbortSignal;
}

let unauthorizedHandler: (() => void) | null = null;
let needsSetupHandler: (() => void) | null = null;
/** Called when the Worker says the family hasn't been set up yet (409 needs_setup). */
export function setNeedsSetupHandler(fn: (() => void) | null) {
  needsSetupHandler = fn;
}
/** Registered once by the app shell: called on any 401 (unless the call opted out). */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

/** Dev-only mock switch: `?mock=1` (remembered for the tab) or VITE_MOCK=1. Always false in production builds. */
export const mockEnabled: boolean = import.meta.env.DEV
  ? (() => {
      try {
        const q = new URLSearchParams(location.search).get("mock");
        if (q === "1") sessionStorage.setItem("cc-mock", "1");
        if (q === "0") sessionStorage.removeItem("cc-mock");
        return import.meta.env.VITE_MOCK === "1" || sessionStorage.getItem("cc-mock") === "1";
      } catch {
        return false;
      }
    })()
  : false;

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const method = opts.method ?? (opts.body === undefined ? "GET" : "POST");
  let res: Response;

  if (import.meta.env.DEV && mockEnabled) {
    const { mockFetch } = await import("../dev/mockApi");
    res = await mockFetch(path, method, opts.body);
  } else {
    try {
      res = await fetch(`/api${path}`, {
        method,
        credentials: "same-origin",
        headers: opts.body === undefined ? { Accept: "application/json" } : { "Content-Type": "application/json", Accept: "application/json" },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: opts.signal,
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      throw new ApiFailure(0, "network", "Can't reach Chore Champs. Check your connection.");
    }
  }

  const isJson = (res.headers.get("content-type") || "").includes("application/json");
  let data: unknown = null;
  if (isJson) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const body = (data ?? {}) as Partial<ApiErrorBody>;
    const code = body.error || (res.status === 401 ? "unauthorized" : res.status === 429 ? "rate_limited" : "http_" + res.status);
    if (res.status === 401 && !opts.noAuthRedirect) unauthorizedHandler?.();
    if (code === "needs_setup") needsSetupHandler?.();
    throw new ApiFailure(res.status, code, body.message || friendly(code));
  }
  if (!isJson) {
    // e.g. the SPA fallback answering /api/* with index.html while the Worker isn't running
    throw new ApiFailure(res.status, "bad_response", "The server sent an unexpected response.");
  }
  return data as T;
}

function friendly(code: string): string {
  switch (code) {
    case "unauthorized":
      return "Please unlock with your PIN.";
    case "rate_limited":
      return "Too many tries. Wait a few minutes and try again.";
    case "insufficient_points":
      return "Not enough points yet.";
    case "goal_exists":
      return "There’s already a team goal. Finish or delete it first.";
    case "not_found":
      return "That item no longer exists.";
    case "bad_request":
      return "Something about that didn't look right.";
    default:
      return "Something went wrong. Please try again.";
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiFailure) return e.message;
  return "Something went wrong. Please try again.";
}
