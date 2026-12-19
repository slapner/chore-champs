import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, Auth } from "./env.ts";
import { forbidden, unauthorized } from "./errors.ts";
import { newToken, sha256 } from "./util.ts";

export const SESSION_COOKIE = "cc_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DEVICE_SEEN_THROTTLE_MS = 60_000;

/** Create a parent session and set the cookie. */
export async function startSession(c: Context<AppEnv>): Promise<void> {
  const token = newToken();
  const now = Date.now();
  await c.env.DB.prepare("INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), now, now + SESSION_TTL_MS)
    .run();
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true, httpOnly: true, sameSite: "Lax" });
}

/**
 * Resolves c.var.auth. Parent = valid cc_session cookie. Device = Bearer token, or ?token= on /api/live only.
 * A cookie wins over a device token.
 */
export const resolveAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("auth", await authenticate(c));
  await next();
};

async function authenticate(c: Context<AppEnv>): Promise<Auth> {
  const db = c.env.DB;
  const now = Date.now();

  const cookie = getCookie(c, SESSION_COOKIE);
  if (cookie) {
    const hash = await sha256(cookie);
    const row = await db.prepare("SELECT expires_at FROM sessions WHERE token_hash = ?").bind(hash).first<{ expires_at: number }>();
    if (row && row.expires_at > now) return { kind: "parent", sessionHash: hash };
  }

  let token: string | undefined;
  const authz = c.req.header("authorization");
  if (authz?.toLowerCase().startsWith("bearer ")) token = authz.slice(7).trim();
  if (!token && c.req.path === "/api/live") token = c.req.query("token") ?? undefined;
  if (token) {
    const row = await db
      .prepare("SELECT id, last_seen_at FROM devices WHERE token_hash = ?")
      .bind(await sha256(token))
      .first<{ id: string; last_seen_at: number | null }>();
    if (row) {
      if (!row.last_seen_at || now - row.last_seen_at > DEVICE_SEEN_THROTTLE_MS) {
        const p = db.prepare("UPDATE devices SET last_seen_at = ? WHERE id = ?").bind(now, row.id).run();
        try {
          c.executionCtx.waitUntil(p);
        } catch {
          await p;
        }
      }
      return { kind: "device", deviceId: row.id };
    }
  }
  return { kind: "none" };
}

/** Parent session required; devices get 403, anonymous 401. */
export const requireParent: MiddlewareHandler<AppEnv> = async (c, next) => {
  const auth = c.var.auth;
  if (auth.kind === "device") throw forbidden();
  if (auth.kind !== "parent") throw unauthorized();
  await next();
};

/** Parent or paired device. */
export const requireAny: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.auth.kind === "none") throw unauthorized();
  await next();
};
