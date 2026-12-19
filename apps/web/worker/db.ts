import type { AppState, Avatar, Chore, Device, Family, Icon, Kid, LedgerEntry, LedgerKind, Reward } from "../shared/contract.ts";
import { weekBoundaries } from "./time.ts";

export interface FamilyRow {
  name: string;
  sounds_on: number;
  time_zone: string;
  pin_hash: string;
  pin_salt: string;
  pin_iter: number;
}
interface KidRow { id: string; name: string; avatar: string; color: string; sort_order: number }
interface ChoreRow { id: string; title: string; points: number; kind: string; icon: string; active: number; sort_order: number }
interface RewardRow { id: string; title: string; cost: number; icon: string; active: number; sort_order: number }
export interface LedgerRow {
  id: string; kid_id: string; delta: number; reason: string; kind: string;
  chore_id: string | null; reward_id: string | null; created_at: number; undone: number;
}
export interface DeviceRow { id: string; name: string; created_at: number; last_seen_at: number | null }

export const LEDGER_COLS = "id, kid_id, delta, reason, kind, chore_id, reward_id, created_at, undone";

export const toFamily = (r: FamilyRow): Family => ({ name: r.name, soundsOn: !!r.sounds_on, timeZone: r.time_zone });
export const toChore = (r: ChoreRow): Chore => ({
  id: r.id, title: r.title, points: r.points, kind: r.kind as Chore["kind"], icon: r.icon as Icon,
  active: !!r.active, sortOrder: r.sort_order,
});
export const toReward = (r: RewardRow): Reward => ({
  id: r.id, title: r.title, cost: r.cost, icon: r.icon as Icon, active: !!r.active, sortOrder: r.sort_order,
});
export const toEntry = (r: LedgerRow): LedgerEntry => ({
  id: r.id, kidId: r.kid_id, delta: r.delta, reason: r.reason, kind: r.kind as LedgerKind,
  choreId: r.chore_id, rewardId: r.reward_id, createdAt: r.created_at, undone: !!r.undone,
});
export const toDevice = (r: DeviceRow): Device => ({ id: r.id, name: r.name, createdAt: r.created_at, lastSeenAt: r.last_seen_at });

export async function getFamily(db: D1Database): Promise<FamilyRow | null> {
  return db.prepare("SELECT name, sounds_on, time_zone, pin_hash, pin_salt, pin_iter FROM family WHERE id = 1").first<FamilyRow>();
}

/** Current balance of one kid (non-undone deltas). */
export async function kidBalance(db: D1Database, kidId: string): Promise<number> {
  const r = await db.prepare("SELECT COALESCE(SUM(delta), 0) AS b FROM ledger WHERE kid_id = ? AND undone = 0").bind(kidId).first<{ b: number }>();
  return r?.b ?? 0;
}

/** Full AppState snapshot. Balances and week stats are computed in SQL. */
export async function buildState(db: D1Database, now = Date.now()): Promise<AppState> {
  const fam = await getFamily(db);
  if (!fam) throw new Error("family not set up");
  const b = weekBoundaries(now, fam.time_zone);
  const dayCase = `CASE ${b.slice(1, 7).map((_, i) => `WHEN created_at < ?${i + 2} THEN ${i}`).join(" ")} ELSE 6 END`;

  const [kids, balances, week, chores, rewards, recent] = await db.batch([
    db.prepare("SELECT id, name, avatar, color, sort_order FROM kids ORDER BY sort_order, created_at"),
    db.prepare("SELECT kid_id, SUM(delta) AS total FROM ledger WHERE undone = 0 GROUP BY kid_id"),
    db
      .prepare(
        `SELECT kid_id, ${dayCase} AS day, SUM(delta) AS total FROM ledger
         WHERE undone = 0 AND delta > 0 AND created_at >= ?1 AND created_at < ?8
         GROUP BY kid_id, day`,
      )
      .bind(...b),
    db.prepare("SELECT id, title, points, kind, icon, active, sort_order FROM chores ORDER BY sort_order, created_at"),
    db.prepare("SELECT id, title, cost, icon, active, sort_order FROM rewards ORDER BY sort_order, created_at"),
    db.prepare(`SELECT ${LEDGER_COLS} FROM ledger ORDER BY created_at DESC, rowid DESC LIMIT 30`),
  ]);

  const bal = new Map<string, number>();
  for (const r of balances.results as { kid_id: string; total: number }[]) bal.set(r.kid_id, r.total);
  const byDay = new Map<string, number[]>();
  for (const r of week.results as { kid_id: string; day: number; total: number }[]) {
    const arr = byDay.get(r.kid_id) ?? Array<number>(7).fill(0);
    arr[r.day] = r.total;
    byDay.set(r.kid_id, arr);
  }

  return {
    family: toFamily(fam),
    kids: (kids.results as KidRow[]).map((k): Kid => {
      const days = byDay.get(k.id) ?? Array<number>(7).fill(0);
      return {
        id: k.id, name: k.name, avatar: k.avatar as Avatar, color: k.color, sortOrder: k.sort_order,
        balance: bal.get(k.id) ?? 0,
        weekEarned: days.reduce((a, n) => a + n, 0),
        weekByDay: days,
      };
    }),
    chores: (chores.results as ChoreRow[]).map(toChore),
    rewards: (rewards.results as RewardRow[]).map(toReward),
    recent: (recent.results as LedgerRow[]).map(toEntry),
    serverTime: now,
  };
}

/** Next sort_order for a table (max + 1). */
export async function nextSort(db: D1Database, table: "kids" | "chores" | "rewards"): Promise<number> {
  const r = await db.prepare(`SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM ${table}`).first<{ n: number }>();
  return r?.n ?? 0;
}
