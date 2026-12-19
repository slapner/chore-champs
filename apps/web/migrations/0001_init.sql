-- Chore Champs initial schema. Times are epoch milliseconds (INTEGER).

CREATE TABLE family (
  id          INTEGER PRIMARY KEY CHECK (id = 1), -- single row
  name        TEXT    NOT NULL,
  sounds_on   INTEGER NOT NULL DEFAULT 1,
  time_zone   TEXT    NOT NULL,
  pin_hash    TEXT    NOT NULL, -- base64url PBKDF2-SHA256 output
  pin_salt    TEXT    NOT NULL, -- base64url random salt
  pin_iter    INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE kids (
  id          TEXT    PRIMARY KEY,
  name        TEXT    NOT NULL,
  avatar      TEXT    NOT NULL,
  color       TEXT    NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);

CREATE TABLE chores (
  id          TEXT    PRIMARY KEY,
  title       TEXT    NOT NULL,
  points      INTEGER NOT NULL CHECK (points > 0),
  kind        TEXT    NOT NULL CHECK (kind IN ('earn', 'deduct')),
  icon        TEXT    NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);

CREATE TABLE rewards (
  id          TEXT    PRIMARY KEY,
  title       TEXT    NOT NULL,
  cost        INTEGER NOT NULL CHECK (cost > 0),
  icon        TEXT    NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);

-- Append-only. Undo flips `undone`. chore_id/reward_id are plain references (no FK)
-- so deleting a chore/reward keeps history; `reason` is denormalized display text.
CREATE TABLE ledger (
  id          TEXT    PRIMARY KEY,
  kid_id      TEXT    NOT NULL REFERENCES kids(id) ON DELETE CASCADE,
  delta       INTEGER NOT NULL,
  reason      TEXT    NOT NULL,
  kind        TEXT    NOT NULL CHECK (kind IN ('chore', 'deduct', 'custom', 'redeem')),
  chore_id    TEXT,
  reward_id   TEXT,
  created_at  INTEGER NOT NULL,
  undone      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX ledger_kid_created ON ledger (kid_id, created_at);
CREATE INDEX ledger_created ON ledger (created_at);

-- Parent sessions. Only the SHA-256 of the token is stored.
CREATE TABLE sessions (
  token_hash  TEXT    PRIMARY KEY,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);

-- Paired TVs (read-only). Only the SHA-256 of the token is stored.
CREATE TABLE devices (
  id            TEXT    PRIMARY KEY,
  name          TEXT    NOT NULL,
  token_hash    TEXT    NOT NULL UNIQUE,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER
);

-- Pending TV pairings (10-minute codes). device_token holds the plaintext token only
-- between claim and the TV's next poll; the row is deleted when the TV picks it up.
CREATE TABLE pairings (
  id            TEXT    PRIMARY KEY,
  code          TEXT    NOT NULL UNIQUE,
  expires_at    INTEGER NOT NULL,
  device_id     TEXT,
  device_token  TEXT,
  created_at    INTEGER NOT NULL
);

-- Failed PIN attempts, for the 5-per-15-minutes login limit.
CREATE TABLE login_attempts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  key         TEXT    NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX login_attempts_key_created ON login_attempts (key, created_at);
