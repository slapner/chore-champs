/**
 * Chore Champs — the single source of truth for the API between
 *   - the Worker (apps/web/worker),
 *   - the phone SPA (apps/web/src),
 *   - the Google TV app (apps/tv, mirrors these shapes in Kotlin).
 * Change this file first, then every consumer. JSON field names are camelCase.
 * All money-like values are integer points. Times are epoch milliseconds (number).
 */

export const AVATARS = ["fox", "owl", "whale", "bear", "cat", "bunny"] as const;
export type Avatar = (typeof AVATARS)[number];

/** Kid colors (hex). Kid.color is one of these values. */
export const KID_COLORS = {
  coral: "#FF6B5B",
  sunflower: "#FFC23C",
  sky: "#3BB4EE",
  mint: "#3DCB8C",
  grape: "#9B7BFF",
  bubblegum: "#FF7EB6",
} as const;

/** Icon keys for chores and rewards. Both apps map these to their own drawn icons. */
export const ICONS = [
  "bed", "dog", "dishes", "broom", "book", "trash", "pot", "heart",
  "star", "plant", "laundry", "car", "alert", "clock",
  "film", "screen", "icecream", "moon", "lego", "gift", "pizza", "game",
] as const;
export type Icon = (typeof ICONS)[number];

export interface Family {
  name: string;
  soundsOn: boolean;
  /** IANA time zone used for "this week"/"today" (e.g. "America/Chicago"). Weeks start Sunday. */
  timeZone: string;
}

export interface Kid {
  id: string;
  name: string;
  avatar: Avatar;
  color: string; // hex from KID_COLORS
  sortOrder: number;
  /** Derived: sum of non-undone ledger deltas. */
  balance: number;
  /** Derived: sum of positive non-undone deltas since start of this week (family TZ). */
  weekEarned: number;
  /** Derived: per-day earned for the current week, index 0 = Sunday. Length 7. */
  weekByDay: number[];
}

export interface Chore {
  id: string;
  title: string;
  points: number; // always positive; kind decides sign
  kind: "earn" | "deduct";
  icon: Icon;
  active: boolean;
  sortOrder: number;
}

export interface Reward {
  id: string;
  title: string;
  cost: number; // positive
  icon: Icon;
  active: boolean;
  sortOrder: number;
}

export type LedgerKind = "chore" | "deduct" | "custom" | "redeem";

export interface LedgerEntry {
  id: string;
  kidId: string;
  delta: number; // + earn, − deduct/redeem
  reason: string; // display text, e.g. "Empty dishwasher", "Redeemed Movie night"
  kind: LedgerKind;
  choreId: string | null;
  rewardId: string | null;
  createdAt: number;
  undone: boolean;
}

export interface Device {
  id: string;
  name: string; // "Living room TV"
  createdAt: number;
  lastSeenAt: number | null;
  /** True while the TV has a live socket open (GET /api/devices only). */
  online?: boolean;
}

/** Full snapshot. Returned by GET /api/state and pushed over the live socket. */
export interface AppState {
  family: Family;
  kids: Kid[]; // sorted by sortOrder
  chores: Chore[]; // sorted by sortOrder, includes inactive
  rewards: Reward[]; // sorted by sortOrder, includes inactive
  recent: LedgerEntry[]; // newest first, last 30, includes undone (flagged)
  serverTime: number;
}

/* ---------------------------------------------------------------- HTTP API
 * Base path /api. JSON in/out. Errors: HTTP 4xx/5xx with body ApiError.
 * Auth:
 *   - Parent: httpOnly cookie "cc_session" set by /api/setup or /api/login (30-day).
 *   - TV device: header "Authorization: Bearer <deviceToken>" (read-only: may call
 *     GET /api/state and open /api/live only).
 *
 *   GET    /api/setup                      -> { needsSetup: boolean }               (no auth)
 *   POST   /api/setup    SetupReq          -> { ok: true } + cookie   (only if needsSetup; seeds sample chores/rewards, no kids)
 *   POST   /api/login    { pin }           -> { ok: true } + cookie   (5 bad tries / 15 min → 429)
 *   POST   /api/logout                     -> { ok: true }
 *   GET    /api/session                    -> { authed: boolean }                    (no auth)
 *   GET    /api/state                      -> AppState                               (parent or device)
 *
 *   PATCH  /api/family   { name?, soundsOn?, timeZone? }          -> AppState
 *   POST   /api/family/pin { currentPin, newPin }                -> { ok: true }
 *
 *   POST   /api/kids     { name, avatar, color }                  -> AppState
 *   PATCH  /api/kids/:id { name?, avatar?, color?, sortOrder? }   -> AppState
 *   DELETE /api/kids/:id                                         -> AppState (deletes their ledger too)
 *
 *   POST   /api/chores   { title, points, kind, icon }            -> AppState
 *   PATCH  /api/chores/:id { title?, points?, kind?, icon?, active?, sortOrder? } -> AppState
 *   DELETE /api/chores/:id                                       -> AppState
 *
 *   POST   /api/rewards  { title, cost, icon }                    -> AppState
 *   PATCH  /api/rewards/:id { title?, cost?, icon?, active?, sortOrder? } -> AppState
 *   DELETE /api/rewards/:id                                      -> AppState
 *
 *   POST   /api/award    AwardReq                                 -> AwardRes
 *   POST   /api/redeem   { kidId, rewardId }                      -> AwardRes  (400 "insufficient_points" if balance < cost)
 *   POST   /api/ledger/:id/undo                                  -> AppState  (toggles undone=true; idempotent)
 *   GET    /api/ledger?kidId=&before=<ms>&limit=<n≤100>           -> { entries: LedgerEntry[] } newest first
 *
 *   TV pairing:
 *   POST   /api/pair/start                                       -> PairStartRes   (no auth; TV calls this)
 *   GET    /api/pair/:pairingId                                  -> PairPollRes    (no auth; TV polls every 2s)
 *   POST   /api/pair/claim { code, name }                        -> { device: Device } (parent; code case-insensitive, dash optional)
 *   GET    /api/devices                                          -> { devices: Device[] } (parent)
 *   DELETE /api/devices/:id                                      -> { ok: true }   (parent; revokes token)
 *
 *   Live:
 *   GET    /api/live  (WebSocket upgrade)  auth: cookie, or ?token=<deviceToken> (Android WebSocket can use header too)
 *          server → client messages: LiveMessage (JSON text frames)
 *          client → server: "ping" text → server replies "pong" (auto-response; keeps hibernation cheap)
 */

export interface ApiError {
  error: string; // machine code: "unauthorized" | "bad_request" | "not_found" | "insufficient_points" | "rate_limited" | "already_setup"
  message?: string;
}

export interface SetupReq {
  familyName: string;
  pin: string; // exactly 4 digits
  timeZone: string;
}

export interface AwardItem {
  /** Either a chore (points/kind/title come from the chore) ... */
  choreId?: string;
  /** ... or a custom adjustment (non-zero integer, may be negative). */
  delta?: number;
  reason?: string; // required with delta; defaults "Bonus" (+) / "Adjustment" (−)
  /** Repeat count for a chore, default 1. */
  count?: number;
}

export interface AwardReq {
  kidId: string;
  items: AwardItem[]; // ≥1
}

export interface AwardRes {
  entries: LedgerEntry[]; // the entries created (one per chore×count / custom item)
  state: AppState;
}

export interface PairStartRes {
  pairingId: string; // opaque, random
  code: string; // 6 chars, shown as "K7Q-2MX" (formatted with a dash after 3), alphabet excludes 0/O/1/I/L
  expiresAt: number; // 10 minutes
}

export type PairPollRes =
  | { status: "pending" }
  | { status: "expired" }
  | { status: "paired"; deviceToken: string; deviceId: string }; // returned once; then the pairing is deleted

/** Pushed to every socket in the family room. */
export type LiveMessage =
  | { type: "state"; state: AppState } // on connect, and after every mutation
  | { type: "celebrate"; event: CelebrateEvent } // sent BEFORE the matching "state" after award/redeem
  | { type: "revoked" }; // device token revoked; TV should drop to pairing screen

export interface CelebrateEvent {
  kidId: string;
  kind: "earn" | "deduct" | "redeem";
  delta: number; // net delta of the whole award request
  reasons: string[]; // e.g. ["Empty dishwasher", "Feed the dog"]
  newBalance: number;
  at: number;
}
