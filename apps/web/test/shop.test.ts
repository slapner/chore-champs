import { describe, expect, it } from "vitest";
import type { AppState, PairStartRes } from "../shared/contract.ts";
import { call, openLive, type Client } from "./helpers.ts";

const kid = (s: AppState, id: string) => s.kids.find((k) => k.id === id)!;

// Avatar shop and emoji icons. One shared D1 for this file, run in order.
describe("avatar shop and emoji icons", { concurrent: false }, () => {
  const parent: Client = {};
  let state: AppState;
  let a: string;

  it("sets up a kid with points", async () => {
    expect((await call(parent, "POST", "/api/setup", { familyName: "Shop", pin: "1234", timeZone: "UTC" })).status).toBe(200);
    state = (await call(parent, "POST", "/api/kids", { name: "Kid A", avatar: "fox", color: "#FF6B5B" })).json;
    a = state.kids[0]!.id;
    expect(kid(state, a).items).toEqual([]);
    expect(kid(state, a).equipped).toEqual({});
    state = (await call(parent, "POST", "/api/award", { kidId: a, items: [{ delta: 100 }] })).json.state;
  });

  it("buys an item, auto-equips it into an empty slot, and celebrates", async () => {
    const live = await openLive(parent);
    await live.until(() => live.messages.length >= 1);
    const r = await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "hat-cap" });
    expect(r.status).toBe(200);
    expect(r.json.entries[0]).toMatchObject({ kind: "item", itemId: "hat-cap", delta: -25 });
    state = r.json.state;
    expect(kid(state, a)).toMatchObject({ balance: 75, items: ["hat-cap"], equipped: { hat: "hat-cap" } });
    await live.until(() => live.messages.length >= 3);
    expect((live.messages[1] as any).event).toMatchObject({ kind: "item", kidId: a, delta: -25, item: { id: "hat-cap", slot: "hat" } });
    live.ws!.close();
  });

  it("does not auto-equip over a worn item, and equips/unequips on request", async () => {
    state = (await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "hat-top" })).json.state;
    expect(kid(state, a)).toMatchObject({ balance: 25, items: ["hat-cap", "hat-top"], equipped: { hat: "hat-cap" } });
    state = (await call(parent, "PUT", `/api/kids/${a}/equipped`, { slot: "hat", itemId: "hat-top" })).json;
    expect(kid(state, a).equipped).toEqual({ hat: "hat-top" });
    expect((await call(parent, "PUT", `/api/kids/${a}/equipped`, { slot: "face", itemId: "hat-cap" })).status).toBe(400);
    expect((await call(parent, "PUT", `/api/kids/${a}/equipped`, { slot: "pet", itemId: "pet-dino" })).json.error).toBe("not_owned");
    state = (await call(parent, "PUT", `/api/kids/${a}/equipped`, { slot: "hat", itemId: null })).json;
    expect(kid(state, a).equipped).toEqual({});
  });

  it("rejects double buys, unknown items and buys it can't afford", async () => {
    expect((await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "hat-cap" })).json.error).toBe("already_owned");
    expect((await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "nope" })).status).toBe(404);
    const poor = await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "pet-dragon" });
    expect(poor.status).toBe(400);
    expect(poor.json.error).toBe("insufficient_points");
    expect(kid((await call(parent, "GET", "/api/state")).json, a).balance).toBe(25);
  });

  it("undoing a purchase refunds it and takes the item off", async () => {
    state = (await call(parent, "PUT", `/api/kids/${a}/equipped`, { slot: "hat", itemId: "hat-top" })).json;
    const buy = state.recent.find((e) => e.itemId === "hat-top")!;
    state = (await call(parent, "POST", `/api/ledger/${buy.id}/undo`)).json;
    expect(kid(state, a)).toMatchObject({ balance: 75, items: ["hat-cap"], equipped: {} });
    // Buying it again works, and fills the now-empty slot.
    state = (await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "hat-top" })).json.state;
    expect(kid(state, a)).toMatchObject({ balance: 25, equipped: { hat: "hat-top" } });
    // Clothing slots work the same way.
    state = (await call(parent, "POST", "/api/award", { kidId: a, items: [{ delta: 200 }] })).json.state;
    state = (await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "top-hoodie" })).json.state;
    state = (await call(parent, "POST", `/api/kids/${a}/items`, { itemId: "back-cape" })).json.state;
    expect(kid(state, a).equipped).toEqual({ hat: "hat-top", top: "top-hoodie", back: "back-cape" });
  });

  it("devices can't shop but can dress up", async () => {
    const start: PairStartRes = (await call({}, "POST", "/api/pair/start")).json;
    await call(parent, "POST", "/api/pair/claim", { code: start.code, name: "TV" });
    const tv: Client = { bearer: (await call({}, "GET", `/api/pair/${start.pairingId}`)).json.deviceToken };
    expect((await call(tv, "POST", `/api/kids/${a}/items`, { itemId: "hand-ball" })).status).toBe(403);
    // Kids can redeem rewards from the TV, with the same balance check.
    await call(parent, "POST", "/api/award", { kidId: a, items: [{ delta: 400 }] });
    const st: AppState = (await call(parent, "GET", "/api/state")).json;
    const cheap = [...st.rewards].sort((x, y) => x.cost - y.cost)[0]!;
    const before = kid(st, a).balance;
    const poor = await call(tv, "POST", "/api/redeem", { kidId: a, rewardId: st.rewards.reduce((m, r) => (r.cost > m.cost ? r : m)).id });
    expect(poor.json.error).toBe("insufficient_points");
    const ok = await call(tv, "POST", "/api/redeem", { kidId: a, rewardId: cheap.id });
    expect(ok.status).toBe(200);
    expect(kid(ok.json.state, a).balance).toBe(before - cheap.cost);
    // Still no awarding or editing from the TV.
    expect((await call(tv, "POST", "/api/award", { kidId: a, items: [{ delta: 5 }] })).status).toBe(403);
    expect((await call(tv, "POST", "/api/rewards", { title: "x", cost: 5, icon: "gift" })).status).toBe(403);
    // ...but kids can dress up from the TV.
    const dressed = await call(tv, "PUT", `/api/kids/${a}/equipped`, { slot: "hat", itemId: "hat-cap" });
    expect(dressed.status).toBe(200);
    expect(kid(dressed.json, a).equipped).toEqual({ hat: "hat-cap", top: "top-hoodie", back: "back-cape" });
  });

  it("accepts emoji icons and rejects text", async () => {
    for (const icon of ["🦷", "🏊‍♀️", "🇺🇸", "👍🏽", "dog"]) {
      const r = await call(parent, "POST", "/api/chores", { title: `T ${icon}`, points: 5, kind: "earn", icon });
      expect(r.status, icon).toBe(200);
    }
    expect(r(await call(parent, "POST", "/api/rewards", { title: "Zoo", cost: 5, icon: "🦁" }))).toBe(200);
    for (const icon of ["hello", "a🦷", "<b>", "", "🦷🦷🦷🦷🦷🦷🦷🦷🦷"]) {
      expect((await call(parent, "POST", "/api/chores", { title: "Bad", points: 5, kind: "earn", icon })).status, icon).toBe(400);
    }
    const s: AppState = (await call(parent, "GET", "/api/state")).json;
    expect(s.chores.map((c) => c.icon)).toEqual(expect.arrayContaining(["🦷", "🏊‍♀️", "🇺🇸"]));
  });
});

const r = (res: { status: number }) => res.status;
