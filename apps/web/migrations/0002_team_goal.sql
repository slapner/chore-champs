-- Team goal: one shared goal every kid can put points into.
-- Ledger gains goal_id/item_id and kinds 'goal' (team goal) and 'item' (avatar shop). SQLite cannot alter a CHECK constraint, so the
-- ledger table is rebuilt and every existing row is copied across unchanged.
-- D1 runs migrations with foreign keys on; ledger -> kids is the only FK involved and
-- nothing references ledger, so deferring FK checks to commit is enough.
PRAGMA defer_foreign_keys = true;

CREATE TABLE team_goals (
  id            TEXT    PRIMARY KEY,
  title         TEXT    NOT NULL,
  icon          TEXT    NOT NULL,
  target        INTEGER NOT NULL CHECK (target > 0),
  created_at    INTEGER NOT NULL,
  completed_at  INTEGER -- NULL while open; at most one open goal (enforced by the API)
);

CREATE TABLE ledger_new (
  id          TEXT    PRIMARY KEY,
  kid_id      TEXT    NOT NULL REFERENCES kids(id) ON DELETE CASCADE,
  delta       INTEGER NOT NULL,
  reason      TEXT    NOT NULL,
  kind        TEXT    NOT NULL CHECK (kind IN ('chore', 'deduct', 'custom', 'redeem', 'goal', 'item')),
  chore_id    TEXT,
  reward_id   TEXT,
  goal_id     TEXT, -- plain reference (no FK), like chore_id/reward_id
  item_id     TEXT, -- shop item id from contract.ts SHOP_ITEMS
  created_at  INTEGER NOT NULL,
  undone      INTEGER NOT NULL DEFAULT 0
);

-- Copy rowid too, so "ORDER BY created_at DESC, rowid DESC" tie-breaks stay the same.
INSERT INTO ledger_new (rowid, id, kid_id, delta, reason, kind, chore_id, reward_id, goal_id, item_id, created_at, undone)
  SELECT rowid, id, kid_id, delta, reason, kind, chore_id, reward_id, NULL, NULL, created_at, undone FROM ledger;

DROP TABLE ledger;
ALTER TABLE ledger_new RENAME TO ledger;

CREATE INDEX ledger_kid_created ON ledger (kid_id, created_at);
CREATE INDEX ledger_created ON ledger (created_at);
CREATE INDEX ledger_goal ON ledger (goal_id) WHERE goal_id IS NOT NULL;
