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

/**
 * Drawn icon keys for chores, rewards and goals. Both apps map these to their own drawn icons.
 * An Icon value is EITHER one of these keys OR a single emoji (e.g. "🦷", "🏊‍♀️", "🇺🇸"), up to 16 UTF-16
 * code units. Use isIconKey() to tell them apart; render anything else as emoji text.
 */
export const ICONS = [
  "bed", "dog", "dishes", "broom", "book", "trash", "pot", "heart",
  "star", "plant", "laundry", "car", "alert", "clock",
  "film", "screen", "icecream", "moon", "lego", "gift", "pizza", "game",
] as const;
export type IconKey = (typeof ICONS)[number];
export type Icon = IconKey | (string & {});
export const isIconKey = (v: string): v is IconKey => (ICONS as readonly string[]).includes(v);

/**
 * Avatar shop: digital items a kid buys with points and wears on their drawn character.
 * Each kid has a full-body character (their avatar's head on a body, see design/characters/README.md)
 * and the round head-only avatar used in small places.
 *
 * Two kinds of item:
 *  - Clothing (slots top, bottom, shoes, back; `art: true`): drawn layers from
 *    design/characters/wearables/<id>.svg, aligned to the shared body. Full-body view only.
 *    Without a top/bottom the body shows its default outfit in the kid's color.
 *  - Accessories (slots hat, face, pet, hand, aura; `art: false`): the item's emoji drawn as text
 *    at anchor points (README gives full-body anchors). On the round avatar of diameter D:
 *      hat  — centred on the top edge, ~0.55·D, tilted a little
 *      face — centred slightly above the middle, ~0.5·D (drawn over the face)
 *      pet  — bottom-right, partly outside the circle, ~0.42·D
 *      hand — bottom-left, ~0.36·D
 *      aura — 3–6 copies orbiting/twinkling around the circle, ~0.18·D each (animate on TV)
 * `emoji` is also every item's thumbnail in lists and the shop.
 * A kid wears at most one item per slot. Buying equips it only if that slot is empty.
 */
export const ITEM_SLOTS = ["hat", "face", "pet", "hand", "aura", "top", "bottom", "shoes", "back"] as const;
export type ItemSlot = (typeof ITEM_SLOTS)[number];

export interface ShopItem {
  id: string;
  name: string;
  emoji: string;
  slot: ItemSlot;
  cost: number;
  /** True for clothing drawn from design/characters/wearables/<id>.svg. */
  art: boolean;
}

/** The fixed catalog. Ids are permanent (stored in the ledger); never reuse or rename an id. */
export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: "hat-cap", name: "Ball cap", emoji: "🧢", slot: "hat", cost: 25, art: false },
  { id: "hat-bow", name: "Big bow", emoji: "🎀", slot: "hat", cost: 25, art: false },
  { id: "hat-sun", name: "Sun hat", emoji: "👒", slot: "hat", cost: 35, art: false },
  { id: "hat-top", name: "Top hat", emoji: "🎩", slot: "hat", cost: 50, art: false },
  { id: "hat-grad", name: "Smarty cap", emoji: "🎓", slot: "hat", cost: 75, art: false },
  { id: "face-glasses", name: "Specs", emoji: "👓", slot: "face", cost: 20, art: false },
  { id: "face-shades", name: "Cool shades", emoji: "🕶️", slot: "face", cost: 40, art: false },
  { id: "face-goggles", name: "Dive goggles", emoji: "🤿", slot: "face", cost: 60, art: false },
  { id: "pet-turtle", name: "Turtle", emoji: "🐢", slot: "pet", cost: 40, art: false },
  { id: "pet-puppy", name: "Puppy", emoji: "🐶", slot: "pet", cost: 80, art: false },
  { id: "pet-kitten", name: "Kitten", emoji: "🐱", slot: "pet", cost: 80, art: false },
  { id: "pet-dino", name: "Dino", emoji: "🦖", slot: "pet", cost: 150, art: false },
  { id: "pet-unicorn", name: "Unicorn", emoji: "🦄", slot: "pet", cost: 200, art: false },
  { id: "pet-dragon", name: "Dragon", emoji: "🐉", slot: "pet", cost: 300, art: false },
  { id: "hand-ball", name: "Soccer ball", emoji: "⚽", slot: "hand", cost: 20, art: false },
  { id: "hand-balloon", name: "Balloon", emoji: "🎈", slot: "hand", cost: 20, art: false },
  { id: "hand-wand", name: "Magic wand", emoji: "🪄", slot: "hand", cost: 70, art: false },
  { id: "hand-guitar", name: "Guitar", emoji: "🎸", slot: "hand", cost: 100, art: false },
  { id: "hand-rocket", name: "Rocket", emoji: "🚀", slot: "hand", cost: 120, art: false },
  { id: "aura-stars", name: "Star trail", emoji: "⭐", slot: "aura", cost: 50, art: false },
  { id: "aura-hearts", name: "Hearts", emoji: "💖", slot: "aura", cost: 50, art: false },
  { id: "aura-sparkles", name: "Sparkles", emoji: "✨", slot: "aura", cost: 90, art: false },
  { id: "aura-rainbow", name: "Rainbows", emoji: "🌈", slot: "aura", cost: 150, art: false },
  { id: "aura-fire", name: "On fire", emoji: "🔥", slot: "aura", cost: 200, art: false },
  { id: "top-stripes", name: "Striped tee", emoji: "👕", slot: "top", cost: 30, art: true },
  { id: "top-jersey", name: "Sports jersey", emoji: "🎽", slot: "top", cost: 50, art: true },
  { id: "top-hoodie", name: "Cozy hoodie", emoji: "🧥", slot: "top", cost: 60, art: true },
  { id: "top-dress", name: "Twirly dress", emoji: "👗", slot: "top", cost: 60, art: true },
  { id: "top-super", name: "Super suit", emoji: "⚡", slot: "top", cost: 120, art: true },
  { id: "bottom-shorts", name: "Shorts", emoji: "🩳", slot: "bottom", cost: 25, art: true },
  { id: "bottom-jeans", name: "Jeans", emoji: "👖", slot: "bottom", cost: 30, art: true },
  { id: "bottom-tutu", name: "Tutu", emoji: "🩰", slot: "bottom", cost: 50, art: true },
  { id: "bottom-rainbow", name: "Rainbow pants", emoji: "🌈", slot: "bottom", cost: 80, art: true },
  { id: "shoes-sneakers", name: "Sneakers", emoji: "👟", slot: "shoes", cost: 30, art: true },
  { id: "shoes-boots", name: "Rain boots", emoji: "🥾", slot: "shoes", cost: 35, art: true },
  { id: "shoes-slippers", name: "Bunny slippers", emoji: "🐰", slot: "shoes", cost: 45, art: true },
  { id: "back-cape", name: "Hero cape", emoji: "🦸", slot: "back", cost: 80, art: true },
  { id: "back-wings", name: "Butterfly wings", emoji: "🦋", slot: "back", cost: 120, art: true },
  { id: "back-jetpack", name: "Jetpack", emoji: "🎒", slot: "back", cost: 150, art: true },
];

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
  /** Shop item ids this kid owns (derived from non-undone "item" ledger entries), in purchase order. */
  items: string[];
  /** What the kid is wearing: slot → item id. Only owned items; missing slot = nothing worn. */
  equipped: Partial<Record<ItemSlot, string>>;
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

/** "goal" = points a kid moved from their balance into the team goal (delta < 0).
 *  "item" = a shop item bought (delta < 0); undoing it takes the item back (and unequips it). */
export type LedgerKind = "chore" | "deduct" | "custom" | "redeem" | "goal" | "item";

export interface LedgerEntry {
  id: string;
  kidId: string;
  delta: number; // + earn, − deduct/redeem
  reason: string; // display text, e.g. "Empty dishwasher", "Redeemed Movie night"
  kind: LedgerKind;
  choreId: string | null;
  rewardId: string | null;
  /** Set when kind = "goal". */
  goalId: string | null;
  /** Set when kind = "item" (a ShopItem id). */
  itemId: string | null;
  createdAt: number;
  undone: boolean;
}

/**
 * A shared goal every kid can put points into (e.g. "Trip to the zoo").
 * At most one goal is open (completedAt = null) at a time.
 * Contributing moves points out of a kid's balance (ledger kind "goal", negative delta);
 * undoing that ledger entry gives the points back. weekEarned is unaffected.
 */
export interface TeamGoal {
  id: string;
  title: string;
  icon: Icon;
  target: number; // positive
  /** Derived: sum of non-undone contributions (positive number). May exceed target. */
  saved: number;
  /** Derived: per-kid non-undone contribution totals, only kids with > 0, sorted by points desc. */
  byKid: { kidId: string; points: number }[];
  createdAt: number;
  /** Set when the parent marks the goal done ("We did it!"). Done goals are not in AppState. */
  completedAt: number | null;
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
  /** The open team goal, or null if there is none. */
  teamGoal: TeamGoal | null;
  recent: LedgerEntry[]; // newest first, last 30, includes undone (flagged)
  serverTime: number;
}

/* ---------------------------------------------------------------- HTTP API
 * Base path /api. JSON in/out. Errors: HTTP 4xx/5xx with body ApiError.
 * Auth:
 *   - Parent: httpOnly cookie "cc_session" set by /api/setup or /api/login (30-day).
 *   - TV device: header "Authorization: Bearer <deviceToken>" (read-only except: may call
 *     GET /api/state, open /api/live, POST /api/redeem (kids redeem rewards with the remote; the TV
 *     asks "Are you sure?" first), and PUT /api/kids/:id/equipped).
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
 *   DELETE /api/kids/:id                                         -> AppState (deletes their ledger and items too)
 *
 *   Avatar shop:
 *   POST   /api/kids/:id/items { itemId }                        -> AwardRes  (400 "insufficient_points"; 409 "already_owned"; equips it if that slot is empty)
 *   PUT    /api/kids/:id/equipped { slot, itemId | null }        -> AppState  (parent OR device — kids dress up with the TV remote;
 *                                                                   itemId must be owned and fit the slot; null takes it off)
 *
 *   POST   /api/chores   { title, points, kind, icon }            -> AppState
 *   PATCH  /api/chores/:id { title?, points?, kind?, icon?, active?, sortOrder? } -> AppState
 *   DELETE /api/chores/:id                                       -> AppState
 *
 *   POST   /api/rewards  { title, cost, icon }                    -> AppState
 *   PATCH  /api/rewards/:id { title?, cost?, icon?, active?, sortOrder? } -> AppState
 *   DELETE /api/rewards/:id                                      -> AppState
 *
 *   POST   /api/award    AwardReq                                 -> AwardRes  (one or many kids; same items for each)
 *   POST   /api/redeem   { kidId, rewardId }                      -> AwardRes  (parent or device; 400 "insufficient_points" if balance < cost)
 *   POST   /api/ledger/:id/undo                                  -> AppState  (toggles undone=true; idempotent)
 *   GET    /api/ledger?kidId=&before=<ms>&limit=<n≤100>           -> { entries: LedgerEntry[] } newest first
 *
 *   Team goal:
 *   POST   /api/goal     { title, icon, target }                  -> AppState  (409 "goal_exists" if one is open)
 *   PATCH  /api/goal/:id { title?, icon?, target? }               -> AppState  (open goal only)
 *   POST   /api/goal/:id/contribute ContributeReq                -> AwardRes  (ledger reason "Team goal: <title>")  (400 "insufficient_points" if any kid's balance < points; all-or-nothing)
 *   POST   /api/goal/:id/complete                                -> AppState  (sets completedAt; allowed any time)
 *   DELETE /api/goal/:id                                         -> AppState  (open goal only; marks its contributions undone = refunds kids)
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
  /** Give exactly one of kidId / kidIds. kidIds: 1–20 distinct kids, each gets every item. */
  kidId?: string;
  kidIds?: string[];
  items: AwardItem[]; // ≥1
}

export interface ContributeReq {
  /** Give exactly one of kidId / kidIds. Each kid puts in `points`. */
  kidId?: string;
  kidIds?: string[];
  points: number; // positive integer, ≤ 100000
}

export interface AwardRes {
  entries: LedgerEntry[]; // the entries created (one per kid × chore×count / custom item)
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
  /** The first (or only) kid. */
  kidId: string;
  kind: "earn" | "deduct" | "redeem" | "goal" | "item";
  delta: number; // net delta PER KID of the whole request (for "goal": minus the points each kid put in)
  reasons: string[]; // per kid, e.g. ["Empty dishwasher", "Feed the dog"]
  newBalance: number; // of kidId
  /** Every kid in the request, in request order, including kidId. Length ≥ 1. */
  kids: { kidId: string; newBalance: number }[];
  /** kind = "goal" only: the goal after the contribution. reached = saved >= target. */
  goal?: { id: string; title: string; icon: Icon; saved: number; target: number; reached: boolean };
  /** kind = "item" only: the item just bought (look up the rest in SHOP_ITEMS by id). */
  item?: ShopItem;
  at: number;
}
