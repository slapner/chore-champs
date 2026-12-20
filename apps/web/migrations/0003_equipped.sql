-- Avatar shop: what each kid wears, one item per slot. Ownership lives in the ledger
-- (kind 'item'); the API only lets owned items be worn, and buildState ignores rows whose
-- purchase was undone.
CREATE TABLE kid_equipped (
  kid_id   TEXT NOT NULL REFERENCES kids(id) ON DELETE CASCADE,
  slot     TEXT NOT NULL,
  item_id  TEXT NOT NULL,
  PRIMARY KEY (kid_id, slot)
);
