import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import type { AppState, AwardRes, CelebrateEvent, LedgerEntry, PairPollRes, PairStartRes } from "../shared/contract.ts";
import { clearSessionCookie, requireAny, requireParent, resolveAuth, SESSION_COOKIE, startSession } from "./auth.ts";
import { buildState, getFamily, kidBalance, LEDGER_COLS, nextSort, toDevice, toEntry, type DeviceRow, type LedgerRow } from "./db.ts";
import type { AppEnv } from "./env.ts";
import { ApiFail, badRequest, notFound } from "./errors.ts";
import { broadcast, connect, deviceTag, onlineDeviceIds, revokeDevice } from "./live.ts";
import * as S from "./schemas.ts";
import { SEED_CHORES, SEED_REWARDS } from "./seed.ts";
import { fromB64url, newId, newPairCode, newToken, normalizePairCode, pbkdf2, PIN_ITERATIONS, b64url, randomBytes, sha256, timingSafeEqualStr } from "./util.ts";

type C = Context<AppEnv>;

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const PAIR_TTL_MS = 10 * 60 * 1000;

async function body<T extends z.ZodType>(c: C, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw badRequest("Body must be JSON");
  }
  const r = schema.safeParse(raw);
  if (!r.success) throw badRequest(z.prettifyError(r.error));
  return r.data;
}

/** Recompute state, push it to every socket (after an optional celebrate), and return it. */
async function publish(c: C, celebrate?: CelebrateEvent): Promise<AppState> {
  const state = await buildState(c.env.DB);
  await broadcast(c.env, state, celebrate);
  return state;
}

/** UPDATE helper for PATCH routes. `cols` maps body keys → column names; booleans become 0/1. */
async function patchRow(c: C, table: string, id: string, data: Record<string, unknown>, cols: Record<string, string>): Promise<void> {
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, col] of Object.entries(cols)) {
    const v = data[k];
    if (v === undefined) continue;
    sets.push(`${col} = ?`);
    vals.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
  }
  if (sets.length === 0) {
    const exists = await c.env.DB.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(id).first();
    if (!exists) throw notFound();
    return;
  }
  const r = await c.env.DB.prepare(`UPDATE ${table} SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id).run();
  if (!r.meta.changes) throw notFound();
}

async function hashPin(pin: string) {
  const salt = randomBytes(16);
  return { hash: await pbkdf2(pin, salt, PIN_ITERATIONS), salt: b64url(salt), iter: PIN_ITERATIONS };
}

async function checkPin(db: D1Database, pin: string): Promise<boolean> {
  const fam = await getFamily(db);
  if (!fam) return false;
  const hash = await pbkdf2(pin, fromB64url(fam.pin_salt), fam.pin_iter);
  return timingSafeEqualStr(hash, fam.pin_hash);
}

export const app = new Hono<AppEnv>().basePath("/api");

app.onError((err, c) => {
  if (err instanceof ApiFail) return c.json(err.body(), err.status);
  console.error(err);
  return c.json({ error: "internal", message: "Something went wrong" }, 500);
});
app.notFound((c) => c.json({ error: "not_found" }, 404));

app.use("*", async (c, next) => {
  await next();
  if (c.res.status !== 101) c.header("cache-control", "no-store");
});
app.use("*", resolveAuth);

/* ------------------------------------------------------------------ setup / auth */

app.get("/setup", async (c) => c.json({ needsSetup: !(await getFamily(c.env.DB)) }));

app.post("/setup", async (c) => {
  const req = await body(c, S.SetupReq);
  const db = c.env.DB;
  if (await getFamily(db)) throw new ApiFail(409, "already_setup");
  const now = Date.now();
  const pin = await hashPin(req.pin);
  try {
    await db.batch([
      db
        .prepare("INSERT INTO family (id, name, sounds_on, time_zone, pin_hash, pin_salt, pin_iter, created_at) VALUES (1, ?, 1, ?, ?, ?, ?, ?)")
        .bind(req.familyName, req.timeZone, pin.hash, pin.salt, pin.iter, now),
      ...SEED_CHORES.map((ch, i) =>
        db
          .prepare("INSERT INTO chores (id, title, points, kind, icon, active, sort_order, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)")
          .bind(newId(), ch.title, ch.points, ch.kind, ch.icon, i, now),
      ),
      ...SEED_REWARDS.map((r, i) =>
        db
          .prepare("INSERT INTO rewards (id, title, cost, icon, active, sort_order, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)")
          .bind(newId(), r.title, r.cost, r.icon, i, now),
      ),
    ]);
  } catch (err) {
    // Lost a race with a concurrent setup (family PK conflict) — the batch rolled back.
    if (await getFamily(db)) throw new ApiFail(409, "already_setup");
    throw err;
  }
  await startSession(c);
  await publish(c);
  return c.json({ ok: true as const });
});

app.post("/login", async (c) => {
  const { pin } = await body(c, S.LoginReq);
  const db = c.env.DB;
  const key = c.req.header("cf-connecting-ip") ?? "unknown";
  const now = Date.now();
  const fails = await db
    .prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE key = ? AND created_at > ?")
    .bind(key, now - LOGIN_WINDOW_MS)
    .first<{ n: number }>();
  if ((fails?.n ?? 0) >= LOGIN_MAX_FAILURES) throw new ApiFail(429, "rate_limited", "Too many tries. Wait 15 minutes.");

  if (!(await getFamily(db))) throw new ApiFail(409, "needs_setup", "Run setup first");
  if (!(await checkPin(db, pin))) {
    await db.batch([
      db.prepare("INSERT INTO login_attempts (key, created_at) VALUES (?, ?)").bind(key, now),
      db.prepare("DELETE FROM login_attempts WHERE created_at < ?").bind(now - LOGIN_WINDOW_MS),
    ]);
    throw new ApiFail(401, "unauthorized", "Wrong PIN");
  }
  await db.batch([
    db.prepare("DELETE FROM login_attempts WHERE key = ?").bind(key),
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
  ]);
  await startSession(c);
  return c.json({ ok: true as const });
});

app.post("/logout", async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  clearSessionCookie(c);
  return c.json({ ok: true as const });
});

app.get("/session", (c) => c.json({ authed: c.var.auth.kind === "parent" }));

app.get("/state", requireAny, async (c) => {
  if (!(await getFamily(c.env.DB))) throw new ApiFail(409, "needs_setup");
  return c.json(await buildState(c.env.DB));
});

/* ------------------------------------------------------------------ family */

app.patch("/family", requireParent, async (c) => {
  const p = await body(c, S.FamilyPatch);
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (p.name !== undefined) {
    sets.push("name = ?");
    vals.push(p.name);
  }
  if (p.soundsOn !== undefined) {
    sets.push("sounds_on = ?");
    vals.push(p.soundsOn ? 1 : 0);
  }
  if (p.timeZone !== undefined) {
    sets.push("time_zone = ?");
    vals.push(p.timeZone);
  }
  if (sets.length) await c.env.DB.prepare(`UPDATE family SET ${sets.join(", ")} WHERE id = 1`).bind(...vals).run();
  return c.json(await publish(c));
});

app.post("/family/pin", requireParent, async (c) => {
  const { currentPin, newPin } = await body(c, S.PinChange);
  const db = c.env.DB;
  if (!(await checkPin(db, currentPin))) throw new ApiFail(401, "unauthorized", "Current PIN is wrong");
  const pin = await hashPin(newPin);
  const auth = c.var.auth as { kind: "parent"; sessionHash: string };
  await db.batch([
    db.prepare("UPDATE family SET pin_hash = ?, pin_salt = ?, pin_iter = ? WHERE id = 1").bind(pin.hash, pin.salt, pin.iter),
    // Sign out every other phone.
    db.prepare("DELETE FROM sessions WHERE token_hash != ?").bind(auth.sessionHash),
  ]);
  return c.json({ ok: true as const });
});

/* ------------------------------------------------------------------ kids */

app.post("/kids", requireParent, async (c) => {
  const k = await body(c, S.KidCreate);
  const db = c.env.DB;
  await db
    .prepare("INSERT INTO kids (id, name, avatar, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId(), k.name, k.avatar, k.color, await nextSort(db, "kids"), Date.now())
    .run();
  return c.json(await publish(c));
});

app.patch("/kids/:id", requireParent, async (c) => {
  const p = await body(c, S.KidPatch);
  await patchRow(c, "kids", c.req.param("id"), p, { name: "name", avatar: "avatar", color: "color", sortOrder: "sort_order" });
  return c.json(await publish(c));
});

app.delete("/kids/:id", requireParent, async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const [, del] = await db.batch([
    db.prepare("DELETE FROM ledger WHERE kid_id = ?").bind(id),
    db.prepare("DELETE FROM kids WHERE id = ?").bind(id),
  ]);
  if (!del!.meta.changes) throw notFound();
  return c.json(await publish(c));
});

/* ------------------------------------------------------------------ chores */

app.post("/chores", requireParent, async (c) => {
  const ch = await body(c, S.ChoreCreate);
  const db = c.env.DB;
  await db
    .prepare("INSERT INTO chores (id, title, points, kind, icon, active, sort_order, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)")
    .bind(newId(), ch.title, ch.points, ch.kind, ch.icon, await nextSort(db, "chores"), Date.now())
    .run();
  return c.json(await publish(c));
});

app.patch("/chores/:id", requireParent, async (c) => {
  const p = await body(c, S.ChorePatch);
  await patchRow(c, "chores", c.req.param("id"), p, {
    title: "title", points: "points", kind: "kind", icon: "icon", active: "active", sortOrder: "sort_order",
  });
  return c.json(await publish(c));
});

app.delete("/chores/:id", requireParent, async (c) => {
  // Ledger rows keep their chore_id and denormalized reason.
  const r = await c.env.DB.prepare("DELETE FROM chores WHERE id = ?").bind(c.req.param("id")).run();
  if (!r.meta.changes) throw notFound();
  return c.json(await publish(c));
});

/* ------------------------------------------------------------------ rewards */

app.post("/rewards", requireParent, async (c) => {
  const r = await body(c, S.RewardCreate);
  const db = c.env.DB;
  await db
    .prepare("INSERT INTO rewards (id, title, cost, icon, active, sort_order, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)")
    .bind(newId(), r.title, r.cost, r.icon, await nextSort(db, "rewards"), Date.now())
    .run();
  return c.json(await publish(c));
});

app.patch("/rewards/:id", requireParent, async (c) => {
  const p = await body(c, S.RewardPatch);
  await patchRow(c, "rewards", c.req.param("id"), p, { title: "title", cost: "cost", icon: "icon", active: "active", sortOrder: "sort_order" });
  return c.json(await publish(c));
});

app.delete("/rewards/:id", requireParent, async (c) => {
  const r = await c.env.DB.prepare("DELETE FROM rewards WHERE id = ?").bind(c.req.param("id")).run();
  if (!r.meta.changes) throw notFound();
  return c.json(await publish(c));
});

/* ------------------------------------------------------------------ points */

app.post("/award", requireParent, async (c) => {
  const req = await body(c, S.AwardReq);
  const db = c.env.DB;
  const kid = await db.prepare("SELECT id FROM kids WHERE id = ?").bind(req.kidId).first();
  if (!kid) throw notFound("Kid not found");

  const choreIds = [...new Set(req.items.flatMap((i) => (i.choreId ? [i.choreId] : [])))];
  const chores = new Map<string, { title: string; points: number; kind: string; active: number }>();
  if (choreIds.length) {
    const rows = await db
      .prepare(`SELECT id, title, points, kind, active FROM chores WHERE id IN (${choreIds.map(() => "?").join(",")})`)
      .bind(...choreIds)
      .all<{ id: string; title: string; points: number; kind: string; active: number }>();
    for (const r of rows.results) chores.set(r.id, r);
  }

  const now = Date.now();
  const entries: LedgerEntry[] = [];
  for (const item of req.items) {
    if (item.choreId) {
      const ch = chores.get(item.choreId);
      if (!ch) throw notFound(`Chore ${item.choreId} not found`);
      if (!ch.active) throw badRequest(`Chore "${ch.title}" is inactive`);
      const earn = ch.kind === "earn";
      for (let n = 0; n < (item.count ?? 1); n++) {
        entries.push({
          id: newId(), kidId: req.kidId, delta: earn ? ch.points : -ch.points, reason: ch.title,
          kind: earn ? "chore" : "deduct", choreId: item.choreId, rewardId: null, createdAt: now, undone: false,
        });
      }
    } else {
      const delta = item.delta!;
      for (let n = 0; n < (item.count ?? 1); n++) {
        entries.push({
          id: newId(), kidId: req.kidId, delta, reason: item.reason || (delta > 0 ? "Bonus" : "Adjustment"),
          kind: "custom", choreId: null, rewardId: null, createdAt: now, undone: false,
        });
      }
    }
  }
  if (entries.length > 100) throw badRequest("Too many entries in one award");
  // Strictly increasing createdAt within one award keeps `GET /api/ledger?before=` paging lossless.
  entries.forEach((e, i) => (e.createdAt = now + i));

  await db.batch(
    entries.map((e) =>
      db
        .prepare(`INSERT INTO ledger (${LEDGER_COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`)
        .bind(e.id, e.kidId, e.delta, e.reason, e.kind, e.choreId, e.rewardId, e.createdAt),
    ),
  );

  const net = entries.reduce((a, e) => a + e.delta, 0);
  const celebrate: CelebrateEvent = {
    kidId: req.kidId,
    kind: net >= 0 ? "earn" : "deduct",
    delta: net,
    reasons: entries.map((e) => e.reason),
    newBalance: await kidBalance(db, req.kidId),
    at: now,
  };
  const state = await publish(c, celebrate);
  return c.json({ entries, state } satisfies AwardRes);
});

app.post("/redeem", requireParent, async (c) => {
  const { kidId, rewardId } = await body(c, S.RedeemReq);
  const db = c.env.DB;
  const [kid, reward] = await db.batch([
    db.prepare("SELECT id FROM kids WHERE id = ?").bind(kidId),
    db.prepare("SELECT id, title, cost, active FROM rewards WHERE id = ?").bind(rewardId),
  ]);
  if (!kid!.results.length) throw notFound("Kid not found");
  const rw = reward!.results[0] as { id: string; title: string; cost: number; active: number } | undefined;
  if (!rw) throw notFound("Reward not found");
  if (!rw.active) throw badRequest(`Reward "${rw.title}" is inactive`);

  const now = Date.now();
  const entry: LedgerEntry = {
    id: newId(), kidId, delta: -rw.cost, reason: `Redeemed ${rw.title}`, kind: "redeem",
    choreId: null, rewardId, createdAt: now, undone: false,
  };
  // Balance check and insert in one statement so two taps can't overspend.
  const ins = await db
    .prepare(
      `INSERT INTO ledger (${LEDGER_COLS})
       SELECT ?1, ?2, ?3, ?4, 'redeem', NULL, ?5, ?6, 0
       WHERE (SELECT COALESCE(SUM(delta), 0) FROM ledger WHERE kid_id = ?2 AND undone = 0) >= ?7`,
    )
    .bind(entry.id, kidId, entry.delta, entry.reason, rewardId, now, rw.cost)
    .run();
  if (!ins.meta.changes) {
    const balance = await kidBalance(db, kidId);
    throw new ApiFail(400, "insufficient_points", `Needs ${rw.cost} points, has ${balance}`);
  }

  const celebrate: CelebrateEvent = {
    kidId, kind: "redeem", delta: entry.delta, reasons: [entry.reason], newBalance: await kidBalance(db, kidId), at: now,
  };
  const state = await publish(c, celebrate);
  return c.json({ entries: [entry], state } satisfies AwardRes);
});

app.post("/ledger/:id/undo", requireParent, async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const row = await db.prepare("SELECT undone FROM ledger WHERE id = ?").bind(id).first<{ undone: number }>();
  if (!row) throw notFound();
  if (!row.undone) await db.prepare("UPDATE ledger SET undone = 1 WHERE id = ?").bind(id).run();
  return c.json(await publish(c));
});

app.get("/ledger", requireParent, async (c) => {
  const q = S.LedgerQuery.safeParse(c.req.query());
  if (!q.success) throw badRequest(z.prettifyError(q.error));
  const { kidId, before, limit } = q.data;
  const where: string[] = [];
  const vals: unknown[] = [];
  if (kidId) {
    where.push("kid_id = ?");
    vals.push(kidId);
  }
  if (before) {
    where.push("created_at < ?");
    vals.push(before);
  }
  const rows = await c.env.DB
    .prepare(`SELECT ${LEDGER_COLS} FROM ledger ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, rowid DESC LIMIT ?`)
    .bind(...vals, limit)
    .all<LedgerRow>();
  return c.json({ entries: rows.results.map(toEntry) });
});

/* ------------------------------------------------------------------ TV pairing & devices */

app.post("/pair/start", async (c) => {
  const db = c.env.DB;
  const now = Date.now();
  // Housekeeping: drop pairings that expired more than 10 minutes ago (claimed or not).
  await db.prepare("DELETE FROM pairings WHERE expires_at < ?").bind(now - PAIR_TTL_MS).run();
  const id = newToken();
  const expiresAt = now + PAIR_TTL_MS;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newPairCode();
    // Reuse of a code is only allowed once the old one has expired unclaimed.
    await db.prepare("DELETE FROM pairings WHERE code = ? AND expires_at < ? AND device_id IS NULL").bind(code, now).run();
    const r = await db
      .prepare("INSERT OR IGNORE INTO pairings (id, code, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, code, expiresAt, now)
      .run();
    if (r.meta.changes) return c.json({ pairingId: id, code, expiresAt } satisfies PairStartRes);
  }
  throw new ApiFail(503, "unavailable", "Could not allocate a pairing code, try again");
});

app.get("/pair/:pairingId", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("pairingId");
  const row = await db
    .prepare("SELECT expires_at, device_id, device_token FROM pairings WHERE id = ?")
    .bind(id)
    .first<{ expires_at: number; device_id: string | null; device_token: string | null }>();
  if (!row) return c.json({ status: "expired" } satisfies PairPollRes);
  if (row.device_id && row.device_token) {
    // Hand the token over exactly once.
    const del = await db.prepare("DELETE FROM pairings WHERE id = ? AND device_token IS NOT NULL").bind(id).run();
    if (!del.meta.changes) return c.json({ status: "expired" } satisfies PairPollRes);
    return c.json({ status: "paired", deviceToken: row.device_token, deviceId: row.device_id } satisfies PairPollRes);
  }
  if (row.expires_at <= Date.now()) {
    await db.prepare("DELETE FROM pairings WHERE id = ?").bind(id).run();
    return c.json({ status: "expired" } satisfies PairPollRes);
  }
  return c.json({ status: "pending" } satisfies PairPollRes);
});

app.post("/pair/claim", requireParent, async (c) => {
  const req = await body(c, S.PairClaim);
  const code = normalizePairCode(req.code);
  if (!code) throw badRequest("Code should be 6 letters/numbers like K7Q-2MX");
  const db = c.env.DB;
  const now = Date.now();
  const p = await db
    .prepare("SELECT id FROM pairings WHERE code = ? AND expires_at > ? AND device_id IS NULL")
    .bind(code, now)
    .first<{ id: string }>();
  if (!p) throw notFound("That code is wrong or expired. Check the TV.");

  const token = newToken();
  const device: DeviceRow = { id: newId(), name: req.name, created_at: now, last_seen_at: null };
  const [, upd] = await db.batch([
    db.prepare("INSERT INTO devices (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)").bind(device.id, device.name, await sha256(token), now),
    db.prepare("UPDATE pairings SET device_id = ?, device_token = ? WHERE id = ? AND device_id IS NULL").bind(device.id, token, p.id),
  ]);
  if (!upd!.meta.changes) {
    await db.prepare("DELETE FROM devices WHERE id = ?").bind(device.id).run();
    throw notFound("That code was just used");
  }
  return c.json({ device: toDevice(device) });
});

app.get("/devices", requireParent, async (c) => {
  const rows = await c.env.DB.prepare("SELECT id, name, created_at, last_seen_at FROM devices ORDER BY created_at").all<DeviceRow>();
  const online = await onlineDeviceIds(c.env);
  return c.json({ devices: rows.results.map((r) => ({ ...toDevice(r), online: online.has(r.id) })) });
});

app.delete("/devices/:id", requireParent, async (c) => {
  const id = c.req.param("id");
  const r = await c.env.DB.prepare("DELETE FROM devices WHERE id = ?").bind(id).run();
  if (!r.meta.changes) throw notFound();
  await revokeDevice(c.env, id);
  return c.json({ ok: true as const });
});

/* ------------------------------------------------------------------ live */

app.get("/live", requireAny, async (c) => {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
    return c.json({ error: "bad_request", message: "Expected a WebSocket upgrade" }, 426);
  }
  if (!(await getFamily(c.env.DB))) throw new ApiFail(409, "needs_setup");
  const auth = c.var.auth;
  const tags = auth.kind === "device" ? ["device", deviceTag(auth.deviceId)] : ["parent"];
  const state = await buildState(c.env.DB);
  // Return the room's 101 response untouched.
  return connect(c.env, tags, state);
});
