import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// Upgrading a database that already has data: apply 0001, add rows, then apply 0002.
describe("migrations", () => {
  it("0002 rebuilds the ledger without losing rows", async () => {
    const db = env.MIGRATION_DB;
    const [m1, m2, ...rest] = env.TEST_MIGRATIONS;
    expect(m1!.name).toMatch(/^0001_/);
    expect(m2!.name).toMatch(/^0002_/);
    await applyD1Migrations(db, [m1!]);

    await db.batch([
      db.prepare("INSERT INTO kids (id, name, avatar, color, sort_order, created_at) VALUES ('k1', 'Kid One', 'fox', '#FF6B5B', 0, 1)"),
      db.prepare("INSERT INTO kids (id, name, avatar, color, sort_order, created_at) VALUES ('k2', 'Kid Two', 'owl', '#3BB4EE', 1, 2)"),
      db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, chore_id, reward_id, created_at, undone) VALUES ('e1', 'k1', 10, 'Make bed', 'chore', 'c1', NULL, 100, 0)"),
      db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, chore_id, reward_id, created_at, undone) VALUES ('e2', 'k1', -5, 'Not listening', 'deduct', 'c2', NULL, 100, 1)"),
      db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, chore_id, reward_id, created_at, undone) VALUES ('e3', 'k2', 7, 'Bonus', 'custom', NULL, NULL, 200, 0)"),
      db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, chore_id, reward_id, created_at, undone) VALUES ('e4', 'k2', -3, 'Redeemed X', 'redeem', NULL, 'r1', 300, 0)"),
    ]);
    const before = await db.prepare("SELECT rowid AS rid, * FROM ledger ORDER BY rowid").all();

    await applyD1Migrations(db, [m1!, m2!, ...rest]);

    const after = await db.prepare("SELECT rowid AS rid, * FROM ledger ORDER BY rowid").all<Record<string, unknown>>();
    expect(after.results).toEqual(before.results.map((r) => ({ ...r, goal_id: null, item_id: null })));
    expect((await db.prepare("SELECT COUNT(*) AS n FROM kids").first())!.n).toBe(2);

    // New kind and column work; the old CHECK still rejects junk; the kid FK still cascades.
    await db.prepare("INSERT INTO team_goals (id, title, icon, target, created_at) VALUES ('g1', 'Zoo', 'star', 100, 400)").run();
    await db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, goal_id, created_at) VALUES ('e5', 'k1', -5, 'Team goal: Zoo', 'goal', 'g1', 500)").run();
    await db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, item_id, created_at) VALUES ('e7', 'k1', -20, 'Bought Specs', 'item', 'face-glasses', 600)").run();
    await db.prepare("INSERT INTO kid_equipped (kid_id, slot, item_id) VALUES ('k2', 'face', 'face-glasses')").run();
    await expect(db.prepare("INSERT INTO ledger (id, kid_id, delta, reason, kind, created_at) VALUES ('e6', 'k1', 1, 'x', 'nope', 1)").run()).rejects.toThrow();
    await expect(db.prepare("INSERT INTO team_goals (id, title, icon, target, created_at) VALUES ('g2', 'Bad', 'star', 0, 1)").run()).rejects.toThrow();
    const idx = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'ledger' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    expect(idx.results.map((r) => r.name)).toEqual(["ledger_created", "ledger_goal", "ledger_kid_created"]);
    await db.prepare("PRAGMA foreign_keys = ON").run();
    await db.prepare("DELETE FROM kids WHERE id = 'k2'").run();
    expect((await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kid_id = 'k2'").first())!.n).toBe(0);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM kid_equipped WHERE kid_id = 'k2'").first())!.n).toBe(0);
  });
});
