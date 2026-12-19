/**
 * DEV-ONLY in-memory mock of the Worker API (enable with `?mock=1` or VITE_MOCK=1 under `vite dev`).
 * Only reachable through a dynamic import guarded by import.meta.env.DEV, so it is not in production bundles.
 * Extra switches: `?mockSetup=1` (needs setup), `?mockLocked=1` (start locked; PIN 1234), `?mockEmpty=1` (no kids).
 */
import type { AppState, AwardItem, Chore, Device, Kid, LedgerEntry, Reward } from "../../shared/contract";

const q = new URLSearchParams(location.search);
const H = 3_600_000;
const now0 = Date.now();
let seq = 100;
const id = () => "m" + seq++;

let needsSetup = q.get("mockSetup") === "1";
let authed = q.get("mockLocked") !== "1" && !needsSetup;
let pin = "1234";
let bad = 0;

const family = { name: "The Champs Crew", soundsOn: true, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };

let kids: Omit<Kid, "balance" | "weekEarned" | "weekByDay">[] =
  q.get("mockEmpty") === "1"
    ? []
    : [
        { id: "k1", name: "Milo", avatar: "fox", color: "#FF6B5B", sortOrder: 0 },
        { id: "k2", name: "June", avatar: "owl", color: "#FFC23C", sortOrder: 1 },
        { id: "k3", name: "Theo", avatar: "whale", color: "#3BB4EE", sortOrder: 2 },
      ];

let chores: Chore[] = [
  ["Make bed", 10, "bed"], ["Feed the dog", 15, "dog"], ["Empty dishwasher", 20, "dishes"], ["Tidy room", 25, "broom"],
  ["Homework done", 30, "book"], ["Take out trash", 15, "trash"], ["Help with dinner", 25, "pot"], ["Kind act", 10, "heart"],
].map(([title, points, icon], i) => ({ id: "c" + i, title: title as string, points: points as number, kind: "earn" as const, icon: icon as Chore["icon"], active: true, sortOrder: i }));
chores.push(
  { id: "c8", title: "Not listening", points: 10, kind: "deduct", icon: "alert", active: true, sortOrder: 8 },
  { id: "c9", title: "Screen time over", points: 15, kind: "deduct", icon: "clock", active: true, sortOrder: 9 },
);

let rewards: Reward[] = [
  ["Pick movie night film", 300, "film"], ["Extra 30 min screen time", 400, "screen"], ["Ice cream trip", 600, "icecream"],
  ["Stay up late", 750, "moon"], ["New Lego set", 2000, "lego"],
].map(([title, cost, icon], i) => ({ id: "r" + i, title: title as string, cost: cost as number, icon: icon as Reward["icon"], active: true, sortOrder: i }));

const devices: Device[] = [{ id: "d1", name: "Living room TV", createdAt: now0 - 50 * H, lastSeenAt: now0 - 20_000 }];

const e = (kidId: string, delta: number, reason: string, ago: number, kind: LedgerEntry["kind"] = "chore"): LedgerEntry => ({
  id: id(), kidId, delta, reason, kind, choreId: null, rewardId: null, createdAt: now0 - ago, undone: false,
});
let ledger: LedgerEntry[] = kids.length
  ? [
      e("k1", 1360, "Starting balance", 400 * H, "custom"), e("k2", 1170, "Starting balance", 400 * H, "custom"), e("k3", 850, "Starting balance", 400 * H, "custom"),
      e("k1", -300, "Redeemed Movie night", 26 * H, "redeem"),
      e("k3", 25, "Tidy room", 25 * H), e("k2", 10, "Kind act", 24 * H),
      e("k2", 10, "Make bed", 9 * H), e("k1", 30, "Homework done", 1.5 * H), e("k3", -10, "Not listening", 1.2 * H, "deduct"),
      e("k1", 15, "Feed the dog", 1 * H), e("k2", 20, "Empty dishwasher", 0.4 * H),
    ]
  : [];
// make weekly numbers resemble the brief
ledger.push(e("k2", 175, "Weekly chores", 50 * H), e("k3", 95, "Weekly chores", 50 * H), e("k1", 135, "Weekly chores", 50 * H));
if (!kids.length) ledger = [];

function snapshot(): AppState {
  const live = ledger.filter((l) => !l.undone);
  const d = new Date();
  const weekStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()).getTime();
  return {
    family: { ...family },
    kids: kids.map((k) => {
      const mine = live.filter((l) => l.kidId === k.id);
      const week = mine.filter((l) => l.createdAt >= weekStart && l.delta > 0);
      const byDay = [0, 0, 0, 0, 0, 0, 0];
      for (const w of week) byDay[new Date(w.createdAt).getDay()] += w.delta;
      return { ...k, balance: mine.reduce((s, l) => s + l.delta, 0), weekEarned: week.reduce((s, l) => s + l.delta, 0), weekByDay: byDay };
    }),
    chores: [...chores],
    rewards: [...rewards],
    recent: [...ledger].filter((l) => l.reason !== "Starting balance" && l.reason !== "Weekly chores").sort((a, b) => b.createdAt - a.createdAt).slice(0, 30),
    serverTime: Date.now(),
  };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const err = (status: number, error: string, message?: string) => json({ error, message }, status);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mockFetch(path: string, method: string, body: unknown): Promise<Response> {
  await sleep(120);
  const url = new URL(path, "http://x");
  const p = url.pathname;
  const b = (body ?? {}) as Record<string, unknown>;
  const m = (re: RegExp) => p.match(re);

  if (p === "/setup" && method === "GET") return json({ needsSetup });
  if (p === "/setup" && method === "POST") {
    needsSetup = false;
    authed = true;
    family.name = String(b.familyName);
    pin = String(b.pin);
    kids = [];
    ledger = [];
    return json({ ok: true });
  }
  if (p === "/session") return json({ authed });
  if (p === "/login") {
    if (bad >= 5) return err(429, "rate_limited");
    if (b.pin !== pin) {
      bad++;
      return err(401, "unauthorized", "Wrong PIN");
    }
    bad = 0;
    authed = true;
    return json({ ok: true });
  }
  if (p === "/logout") {
    authed = false;
    return json({ ok: true });
  }
  if (!authed) return err(401, "unauthorized");

  if (p === "/state") return json(snapshot());
  if (p === "/family" && method === "PATCH") {
    Object.assign(family, b);
    return json(snapshot());
  }
  if (p === "/family/pin") {
    if (b.currentPin !== pin) return err(400, "bad_request", "Current PIN is wrong");
    pin = String(b.newPin);
    return json({ ok: true });
  }
  if (p === "/kids" && method === "POST") {
    kids.push({ id: id(), name: String(b.name), avatar: b.avatar as Kid["avatar"], color: String(b.color), sortOrder: kids.length });
    return json(snapshot());
  }
  let r;
  if ((r = m(/^\/kids\/(\w+)$/))) {
    if (method === "DELETE") {
      kids = kids.filter((k) => k.id !== r![1]);
      ledger = ledger.filter((l) => l.kidId !== r![1]);
    } else kids = kids.map((k) => (k.id === r![1] ? { ...k, ...b } : k));
    return json(snapshot());
  }
  if (p === "/chores" && method === "POST") {
    chores.push({ id: id(), active: true, sortOrder: chores.length, ...(b as Pick<Chore, "title" | "points" | "kind" | "icon">) });
    return json(snapshot());
  }
  if ((r = m(/^\/chores\/(\w+)$/))) {
    if (method === "DELETE") chores = chores.filter((c) => c.id !== r![1]);
    else chores = chores.map((c) => (c.id === r![1] ? { ...c, ...b } : c));
    return json(snapshot());
  }
  if (p === "/rewards" && method === "POST") {
    rewards.push({ id: id(), active: true, sortOrder: rewards.length, ...(b as Pick<Reward, "title" | "cost" | "icon">) });
    return json(snapshot());
  }
  if ((r = m(/^\/rewards\/(\w+)$/))) {
    if (method === "DELETE") rewards = rewards.filter((c) => c.id !== r![1]);
    else rewards = rewards.map((c) => (c.id === r![1] ? { ...c, ...b } : c));
    return json(snapshot());
  }
  if (p === "/award") {
    const kidId = String(b.kidId);
    const created: LedgerEntry[] = [];
    for (const it of b.items as AwardItem[]) {
      if (it.choreId) {
        const c = chores.find((x) => x.id === it.choreId)!;
        for (let i = 0; i < (it.count ?? 1); i++)
          created.push({ ...e(kidId, c.kind === "earn" ? c.points : -c.points, c.title, 0, c.kind === "earn" ? "chore" : "deduct"), choreId: c.id });
      } else if (it.delta) created.push(e(kidId, it.delta, it.reason || (it.delta > 0 ? "Bonus" : "Adjustment"), 0, "custom"));
    }
    ledger.push(...created);
    return json({ entries: created, state: snapshot() });
  }
  if (p === "/redeem") {
    const rw = rewards.find((x) => x.id === b.rewardId)!;
    const kid = snapshot().kids.find((k) => k.id === b.kidId)!;
    if (kid.balance < rw.cost) return err(400, "insufficient_points");
    const en = { ...e(kid.id, -rw.cost, "Redeemed " + rw.title, 0, "redeem"), rewardId: rw.id };
    ledger.push(en);
    return json({ entries: [en], state: snapshot() });
  }
  if ((r = m(/^\/ledger\/(\w+)\/undo$/))) {
    ledger = ledger.map((l) => (l.id === r![1] ? { ...l, undone: true } : l));
    return json(snapshot());
  }
  if (p === "/ledger") {
    const kidId = url.searchParams.get("kidId");
    const before = Number(url.searchParams.get("before") || Infinity);
    const limit = Number(url.searchParams.get("limit") || 50);
    const entries = [...ledger]
      .filter((l) => (!kidId || l.kidId === kidId) && l.createdAt < before)
      .sort((a, b2) => b2.createdAt - a.createdAt)
      .slice(0, limit);
    return json({ entries });
  }
  if (p === "/pair/claim") {
    const code = String(b.code).replace(/-/g, "").toUpperCase();
    if (code.length !== 6) return err(400, "bad_request", "Codes are 6 characters");
    if (code === "AAAAAA") return err(404, "not_found", "That code has expired. Check the TV for a new one.");
    const d = { id: id(), name: String(b.name), createdAt: Date.now(), lastSeenAt: Date.now() };
    devices.push(d);
    return json({ device: d });
  }
  if (p === "/devices") return json({ devices });
  if ((r = m(/^\/devices\/(\w+)$/))) {
    const i = devices.findIndex((d) => d.id === r![1]);
    if (i >= 0) devices.splice(i, 1);
    return json({ ok: true });
  }
  return err(404, "not_found");
}
