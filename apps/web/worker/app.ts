import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { SHOP_ITEMS, type ItemSlot } from "../shared/contract.ts";
import type { AppState, AwardRes, CelebrateEvent, Icon, LedgerEntry, PairPollRes, PairStartRes } from "../shared/contract.ts";
import { clearSessionCookie, requireAny, requireParent, resolveAuth, SESSION_COOKIE, startSession } from "./auth.ts";
import { buildState, getFamily, kidBalance, LEDGER_COLS, nextSort, openGoal, toDevice, toEntry, type DeviceRow, type LedgerRow } from "./db.ts";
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

/**
 * Recompute state, push it to every socket (after an optional celebrate), and return it.
 * The celebrate event is built from the fresh state so balances come from the same snapshot.
 */
async function publish(c: C, celebrate?: (state: AppState) => CelebrateEvent): Promise<AppState> {
  const state = await buildState(c.env.DB);
  await broadcast(c.env, state, celebrate?.(state));
  return state;
}

/** Balances of `kidIds` (request order) from a state snapshot. */
function kidBalances(state: AppState, kidIds: string[]): CelebrateEvent["kids"] {
  const bal = new Map(state.kids.map((k) => [k.id, k.balance]));
  return kidIds.map((kidId) => ({ kidId, newBalance: bal.get(kidId) ?? 0 }));
}

/** 404 unless every id is an existing kid. */
async function requireKids(db: D1Database, kidIds: string[]): Promise<void> {
  const r = await db
    .prepare(`SELECT COUNT(*) AS n FROM kids WHERE id IN (${kidIds.map(() => "?").join(",")})`)
    .bind(...kidIds)
    .first<{ n: number }>();
  if ((r?.n ?? 0) !== kidIds.length) throw notFound(kidIds.length > 1 ? "Kid not found (one or more)" : "Kid not found");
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
  if (c.res.status !== 101 && !c.res.headers.has("cache-control")) c.header("cache-control", "no-store");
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

/* ------------------------------------------------------------------ avatar shop */

app.post("/kids/:id/items", requireParent, async (c) => {
  const kidId = c.req.param("id");
  const { itemId } = await body(c, S.BuyItemReq);
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) throw notFound("Item not found");
  const db = c.env.DB;
  await requireKids(db, [kidId]);

  const now = Date.now();
  const entry: LedgerEntry = {
    id: newId(), kidId, delta: -item.cost, reason: `Bought ${item.name} ${item.emoji}`, kind: "item",
    choreId: null, rewardId: null, goalId: null, itemId: item.id, createdAt: now, undone: false,
  };
  // Balance and not-already-owned checks in the same statement as the insert, so double taps are safe.
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT INTO ledger (${LEDGER_COLS})
         SELECT ?1, ?2, ?3, ?4, 'item', NULL, NULL, NULL, ?5, ?6, 0
         WHERE (SELECT COALESCE(SUM(delta), 0) FROM ledger WHERE kid_id = ?2 AND undone = 0) >= ?7
           AND NOT EXISTS (SELECT 1 FROM ledger WHERE kid_id = ?2 AND kind = 'item' AND item_id = ?5 AND undone = 0)`,
      )
      .bind(entry.id, kidId, entry.delta, entry.reason, item.id, now, item.cost),
    // Wear it straight away if that slot is free (or holds an item whose purchase was undone).
    db
      .prepare(
        `INSERT INTO kid_equipped (kid_id, slot, item_id)
         SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM ledger WHERE id = ?4)
         ON CONFLICT (kid_id, slot) DO UPDATE SET item_id = excluded.item_id
         WHERE NOT EXISTS (SELECT 1 FROM ledger WHERE kid_id = kid_equipped.kid_id AND kind = 'item'
                           AND item_id = kid_equipped.item_id AND undone = 0)`,
      )
      .bind(kidId, item.slot, item.id, entry.id),
  ]);
  if (!ins!.meta.changes) {
    const owned = await db
      .prepare("SELECT 1 FROM ledger WHERE kid_id = ? AND kind = 'item' AND item_id = ? AND undone = 0")
      .bind(kidId, item.id)
      .first();
    if (owned) throw new ApiFail(409, "already_owned", `Already has the ${item.name}`);
    const balance = await kidBalance(db, kidId);
    throw new ApiFail(400, "insufficient_points", `Needs ${item.cost} points, has ${balance}`);
  }

  const state = await publish(c, (st) => {
    const kids = kidBalances(st, [kidId]);
    return { kidId, kind: "item", delta: entry.delta, reasons: [entry.reason], newBalance: kids[0]!.newBalance, kids, item, at: now };
  });
  return c.json({ entries: [entry], state } satisfies AwardRes);
});

app.put("/kids/:id/equipped", requireAny, async (c) => {
  const kidId = c.req.param("id");
  const { slot, itemId } = await body(c, S.EquipReq);
  const db = c.env.DB;
  await requireKids(db, [kidId]);
  if (itemId === null) {
    await db.prepare("DELETE FROM kid_equipped WHERE kid_id = ? AND slot = ?").bind(kidId, slot).run();
  } else {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) throw notFound("Item not found");
    if (item.slot !== (slot as ItemSlot)) throw badRequest(`${item.name} goes in the ${item.slot} slot`);
    const owned = await db
      .prepare("SELECT 1 FROM ledger WHERE kid_id = ? AND kind = 'item' AND item_id = ? AND undone = 0")
      .bind(kidId, itemId)
      .first();
    if (!owned) throw new ApiFail(400, "not_owned", `Doesn't own the ${item.name} yet`);
    await db
      .prepare("INSERT INTO kid_equipped (kid_id, slot, item_id) VALUES (?, ?, ?) ON CONFLICT (kid_id, slot) DO UPDATE SET item_id = excluded.item_id")
      .bind(kidId, slot, itemId)
      .run();
  }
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
  await requireKids(db, req.kids);

  const choreIds = [...new Set(req.items.flatMap((i) => (i.choreId ? [i.choreId] : [])))];
  const chores = new Map<string, { title: string; points: number; kind: string; active: number }>();
  if (choreIds.length) {
    const rows = await db
      .prepare(`SELECT id, title, points, kind, active FROM chores WHERE id IN (${choreIds.map(() => "?").join(",")})`)
      .bind(...choreIds)
      .all<{ id: string; title: string; points: number; kind: string; active: number }>();
    for (const r of rows.results) chores.set(r.id, r);
  }

  // What each kid gets (same list for every kid).
  type Line = Pick<LedgerEntry, "delta" | "reason" | "kind" | "choreId">;
  const lines: Line[] = [];
  for (const item of req.items) {
    let line: Line;
    if (item.choreId) {
      const ch = chores.get(item.choreId);
      if (!ch) throw notFound(`Chore ${item.choreId} not found`);
      if (!ch.active) throw badRequest(`Chore "${ch.title}" is inactive`);
      const earn = ch.kind === "earn";
      line = { delta: earn ? ch.points : -ch.points, reason: ch.title, kind: earn ? "chore" : "deduct", choreId: item.choreId };
    } else {
      const delta = item.delta!;
      line = { delta, reason: item.reason || (delta > 0 ? "Bonus" : "Adjustment"), kind: "custom", choreId: null };
    }
    for (let n = 0; n < (item.count ?? 1); n++) lines.push(line);
  }
  if (lines.length * req.kids.length > 100) throw badRequest("Too many entries in one award");

  const now = Date.now();
  // Strictly increasing createdAt within one award keeps `GET /api/ledger?before=` paging lossless.
  let seq = 0;
  const entries: LedgerEntry[] = req.kids.flatMap((kidId) =>
    lines.map((l) => ({ id: newId(), kidId, ...l, rewardId: null, goalId: null, itemId: null, createdAt: now + seq++, undone: false })),
  );

  await db.batch(
    entries.map((e) =>
      db
        .prepare(`INSERT INTO ledger (${LEDGER_COLS}) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 0)`)
        .bind(e.id, e.kidId, e.delta, e.reason, e.kind, e.choreId, e.createdAt),
    ),
  );

  const net = lines.reduce((a, l) => a + l.delta, 0);
  const state = await publish(c, (st) => {
    const kids = kidBalances(st, req.kids);
    return {
      kidId: req.kids[0]!, kind: net >= 0 ? "earn" : "deduct", delta: net, reasons: lines.map((l) => l.reason),
      newBalance: kids[0]!.newBalance, kids, at: now,
    };
  });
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
    choreId: null, rewardId, goalId: null, itemId: null, createdAt: now, undone: false,
  };
  // Balance check and insert in one statement so two taps can't overspend.
  const ins = await db
    .prepare(
      `INSERT INTO ledger (${LEDGER_COLS})
       SELECT ?1, ?2, ?3, ?4, 'redeem', NULL, ?5, NULL, NULL, ?6, 0
       WHERE (SELECT COALESCE(SUM(delta), 0) FROM ledger WHERE kid_id = ?2 AND undone = 0) >= ?7`,
    )
    .bind(entry.id, kidId, entry.delta, entry.reason, rewardId, now, rw.cost)
    .run();
  if (!ins.meta.changes) {
    const balance = await kidBalance(db, kidId);
    throw new ApiFail(400, "insufficient_points", `Needs ${rw.cost} points, has ${balance}`);
  }

  const state = await publish(c, (st) => {
    const kids = kidBalances(st, [kidId]);
    return { kidId, kind: "redeem", delta: entry.delta, reasons: [entry.reason], newBalance: kids[0]!.newBalance, kids, at: now };
  });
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

/* ------------------------------------------------------------------ team goal */

app.post("/goal", requireParent, async (c) => {
  const g = await body(c, S.GoalCreate);
  // Insert only when no goal is open, in one statement, so two taps can't open two goals.
  const r = await c.env.DB
    .prepare(
      `INSERT INTO team_goals (id, title, icon, target, created_at, completed_at)
       SELECT ?, ?, ?, ?, ?, NULL WHERE NOT EXISTS (SELECT 1 FROM team_goals WHERE completed_at IS NULL)`,
    )
    .bind(newId(), g.title, g.icon, g.target, Date.now())
    .run();
  if (!r.meta.changes) throw new ApiFail(409, "goal_exists", "Finish or delete the current team goal first");
  return c.json(await publish(c));
});

app.patch("/goal/:id", requireParent, async (c) => {
  const p = await body(c, S.GoalPatch);
  const db = c.env.DB;
  const id = c.req.param("id");
  if (!(await openGoal(db, id))) throw notFound("Team goal not found");
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, col] of [["title", "title"], ["icon", "icon"], ["target", "target"]] as const) {
    if (p[k] === undefined) continue;
    sets.push(`${col} = ?`);
    vals.push(p[k]);
  }
  if (sets.length) {
    const r = await db.prepare(`UPDATE team_goals SET ${sets.join(", ")} WHERE id = ? AND completed_at IS NULL`).bind(...vals, id).run();
    if (!r.meta.changes) throw notFound("Team goal not found");
  }
  return c.json(await publish(c));
});

app.post("/goal/:id/contribute", requireParent, async (c) => {
  const { kids: kidIds, points } = await body(c, S.ContributeReq);
  const db = c.env.DB;
  const goalId = c.req.param("id");
  const goal = await openGoal(db, goalId);
  if (!goal) throw notFound("Team goal not found");
  await requireKids(db, kidIds);

  const now = Date.now();
  const reason = `Team goal: ${goal.title}`;
  const entries: LedgerEntry[] = kidIds.map((kidId, i) => ({
    id: newId(), kidId, delta: -points, reason, kind: "goal",
    choreId: null, rewardId: null, goalId, itemId: null, createdAt: now + i, undone: false,
  }));
  // One statement inserts a row for every kid, or none at all: nothing is inserted if any listed
  // kid's balance is below `points` or the goal is no longer open. The check runs in SQL, so
  // double taps can't overspend. (SQLite evaluates the whole SELECT before inserting.)
  const rows = JSON.stringify(entries.map((e) => ({ id: e.id, kid: e.kidId, at: e.createdAt })));
  const ins = await db
    .prepare(
      `INSERT INTO ledger (${LEDGER_COLS})
       SELECT json_extract(r.value, '$.id'), json_extract(r.value, '$.kid'), -?2, ?3, 'goal', NULL, NULL, ?4, NULL,
              json_extract(r.value, '$.at'), 0
       FROM json_each(?1) AS r
       WHERE EXISTS (SELECT 1 FROM team_goals WHERE id = ?4 AND completed_at IS NULL)
         AND NOT EXISTS (
           SELECT 1 FROM json_each(?1) AS k
           WHERE (SELECT COALESCE(SUM(delta), 0) FROM ledger WHERE kid_id = json_extract(k.value, '$.kid') AND undone = 0) < ?2
         )`,
    )
    .bind(rows, points, reason, goalId)
    .run();
  if (ins.meta.changes !== entries.length) {
    if (ins.meta.changes) throw new Error(`contribute inserted ${ins.meta.changes} of ${entries.length} rows`); // can't happen
    if (!(await openGoal(db, goalId))) throw notFound("Team goal not found");
    const short = await db
      .prepare(
        `SELECT k.name, COALESCE(SUM(l.delta), 0) AS b FROM kids k LEFT JOIN ledger l ON l.kid_id = k.id AND l.undone = 0
         WHERE k.id IN (${kidIds.map(() => "?").join(",")}) GROUP BY k.id HAVING b < ?`,
      )
      .bind(...kidIds, points)
      .all<{ name: string; b: number }>();
    const who = short.results.map((r) => `${r.name} has ${r.b}`).join(", ");
    throw new ApiFail(400, "insufficient_points", `Each kid needs ${points} points${who ? ` (${who})` : ""}`);
  }

  const state = await publish(c, (st) => {
    const kids = kidBalances(st, kidIds);
    const tg = st.teamGoal;
    const saved = tg?.id === goalId ? tg.saved : 0;
    return {
      kidId: kidIds[0]!, kind: "goal", delta: -points, reasons: [reason], newBalance: kids[0]!.newBalance, kids,
      goal: { id: goalId, title: goal.title, icon: goal.icon as Icon, saved, target: goal.target, reached: saved >= goal.target },
      at: now,
    };
  });
  return c.json({ entries, state } satisfies AwardRes);
});

app.post("/goal/:id/complete", requireParent, async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const r = await db.prepare("UPDATE team_goals SET completed_at = ? WHERE id = ? AND completed_at IS NULL").bind(Date.now(), id).run();
  if (!r.meta.changes) {
    // Already completed: idempotent. Unknown: 404.
    if (!(await db.prepare("SELECT 1 FROM team_goals WHERE id = ?").bind(id).first())) throw notFound("Team goal not found");
  }
  return c.json(await publish(c));
});

app.delete("/goal/:id", requireParent, async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  // Refund every kid (undo the contributions; history stays), then drop the goal. Open goal only.
  const [, del] = await db.batch([
    db.prepare("UPDATE ledger SET undone = 1 WHERE goal_id = ?1 AND EXISTS (SELECT 1 FROM team_goals WHERE id = ?1 AND completed_at IS NULL)").bind(id),
    db.prepare("DELETE FROM team_goals WHERE id = ? AND completed_at IS NULL").bind(id),
  ]);
  if (!del!.meta.changes) throw notFound("Team goal not found");
  return c.json(await publish(c));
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
