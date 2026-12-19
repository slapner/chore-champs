import { describe, expect, it } from "vitest";
import type { AppState, AwardRes, Device, PairStartRes } from "../shared/contract.ts";
import { PAIR_ALPHABET } from "../worker/util.ts";
import { call, openLive, type Client } from "./helpers.ts";

// One shared D1 per test file, so these run in order as one story.
describe("chore champs API", { concurrent: false }, () => {
  const parent: Client = {};
  const anon: Client = {};
  let state: AppState;
  let kidA: string;
  let kidB: string;

  it("reports needsSetup and rejects state before setup", async () => {
    expect((await call(anon, "GET", "/api/setup")).json).toEqual({ needsSetup: true });
    expect((await call(anon, "GET", "/api/session")).json).toEqual({ authed: false });
    expect((await call(anon, "GET", "/api/state")).status).toBe(401);
  });

  it("validates setup bodies", async () => {
    const r = await call({}, "POST", "/api/setup", { familyName: "Test", pin: "12a4", timeZone: "America/Chicago" });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe("bad_request");
    const tz = await call({}, "POST", "/api/setup", { familyName: "Test", pin: "1234", timeZone: "Mars/Olympus" });
    expect(tz.status).toBe(400);
  });

  it("sets up, seeds chores/rewards, signs in", async () => {
    const r = await call(parent, "POST", "/api/setup", { familyName: "The Testers", pin: "1234", timeZone: "America/Chicago" });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true });
    const sc = r.headers.get("set-cookie")!;
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/Secure/i);
    expect(sc).toMatch(/SameSite=Lax/i);
    expect(sc).toMatch(/Max-Age=2592000/);
    expect(parent.cookie).toBeDefined();

    expect((await call(anon, "GET", "/api/setup")).json).toEqual({ needsSetup: false });
    expect((await call(parent, "GET", "/api/session")).json).toEqual({ authed: true });
    const again = await call({}, "POST", "/api/setup", { familyName: "X", pin: "9999", timeZone: "UTC" });
    expect(again.status).toBe(409);
    expect(again.json.error).toBe("already_setup");

    state = (await call(parent, "GET", "/api/state")).json;
    expect(state.family).toEqual({ name: "The Testers", soundsOn: true, timeZone: "America/Chicago" });
    expect(state.kids).toEqual([]);
    expect(state.chores.map((c) => [c.title, c.points, c.kind, c.icon])).toEqual([
      ["Make bed", 10, "earn", "bed"],
      ["Feed the dog", 15, "earn", "dog"],
      ["Empty dishwasher", 20, "earn", "dishes"],
      ["Tidy room", 25, "earn", "broom"],
      ["Homework done", 30, "earn", "book"],
      ["Take out trash", 15, "earn", "trash"],
      ["Help with dinner", 25, "earn", "pot"],
      ["Kind act", 10, "earn", "heart"],
      ["Not listening", 10, "deduct", "alert"],
      ["Screen time over", 15, "deduct", "clock"],
    ]);
    expect(state.rewards.map((r) => [r.title, r.cost, r.icon])).toEqual([
      ["Pick movie night film", 300, "film"],
      ["Extra 30 min screen time", 400, "screen"],
      ["Ice cream trip", 600, "icecream"],
      ["Stay up late", 750, "moon"],
      ["New Lego set", 2000, "lego"],
    ]);
    expect(state.chores.every((c) => /^[A-Za-z0-9_-]{16}$/.test(c.id))).toBe(true);
  });

  it("logs out and back in", async () => {
    const tmp: Client = {};
    expect((await call(tmp, "POST", "/api/login", { pin: "1234" })).status).toBe(200);
    expect((await call(tmp, "GET", "/api/session")).json.authed).toBe(true);
    expect((await call(tmp, "POST", "/api/logout")).json).toEqual({ ok: true });
    expect(tmp.cookie).toBeUndefined();
  });

  it("adds and edits kids", async () => {
    let r = await call(parent, "POST", "/api/kids", { name: "Ava", avatar: "fox", color: "#ff6b5b" });
    expect(r.status).toBe(200);
    r = await call(parent, "POST", "/api/kids", { name: "Ben", avatar: "owl", color: "#3BB4EE" });
    state = r.json;
    expect(state.kids.map((k) => [k.name, k.color, k.sortOrder, k.balance, k.weekEarned, k.weekByDay.length])).toEqual([
      ["Ava", "#FF6B5B", 0, 0, 0, 7],
      ["Ben", "#3BB4EE", 1, 0, 0, 7],
    ]);
    [kidA, kidB] = state.kids.map((k) => k.id) as [string, string];
    expect((await call(parent, "POST", "/api/kids", { name: "Bad", avatar: "dragon", color: "#FF6B5B" })).status).toBe(400);
    expect((await call(parent, "POST", "/api/kids", { name: "Bad", avatar: "fox", color: "#123456" })).status).toBe(400);
    r = await call(parent, "PATCH", `/api/kids/${kidB}`, { name: "Benny" });
    expect(r.json.kids[1].name).toBe("Benny");
    expect((await call(parent, "PATCH", "/api/kids/nope", { name: "x" })).status).toBe(404);
  });

  it("awards chores and custom points, broadcasting celebrate then state", async () => {
    const live = await openLive(parent);
    expect(live.res.status).toBe(101);
    await live.until(() => live.messages.length >= 1);
    expect((live.messages[0] as any).type).toBe("state");

    const bed = state.chores.find((c) => c.title === "Make bed")!;
    const dog = state.chores.find((c) => c.title === "Feed the dog")!;
    const r = await call(parent, "POST", "/api/award", {
      kidId: kidA,
      items: [{ choreId: bed.id, count: 2 }, { choreId: dog.id }, { delta: 5 }],
    });
    expect(r.status).toBe(200);
    const res: AwardRes = r.json;
    expect(res.entries.map((e) => [e.delta, e.reason, e.kind])).toEqual([
      [10, "Make bed", "chore"],
      [10, "Make bed", "chore"],
      [15, "Feed the dog", "chore"],
      [5, "Bonus", "custom"],
    ]);
    const ava = res.state.kids.find((k) => k.id === kidA)!;
    expect(ava.balance).toBe(40);
    expect(ava.weekEarned).toBe(40);
    expect(ava.weekByDay.reduce((a, b) => a + b, 0)).toBe(40);
    expect(res.state.recent[0]!.reason).toBe("Bonus"); // newest first

    await live.until(() => live.messages.length >= 3);
    const [celebrate, st] = live.messages.slice(1) as any[];
    expect(celebrate).toMatchObject({ type: "celebrate", event: { kidId: kidA, kind: "earn", delta: 40, newBalance: 40 } });
    expect(celebrate.event.reasons).toEqual(["Make bed", "Make bed", "Feed the dog", "Bonus"]);
    expect(st.type).toBe("state");
    expect(st.state.kids.find((k: any) => k.id === kidA).balance).toBe(40);

    // A deduction: negative, doesn't count toward weekEarned.
    const listen = state.chores.find((c) => c.title === "Not listening")!;
    const d = await call(parent, "POST", "/api/award", { kidId: kidA, items: [{ choreId: listen.id }] });
    expect(d.json.entries[0]).toMatchObject({ delta: -10, kind: "deduct" });
    const ava2 = d.json.state.kids.find((k: any) => k.id === kidA);
    expect([ava2.balance, ava2.weekEarned]).toEqual([30, 40]);
    await live.until(() => live.messages.length >= 5);
    expect((live.messages[3] as any).event).toMatchObject({ kind: "deduct", delta: -10, newBalance: 30 });

    expect((await call(parent, "POST", "/api/award", { kidId: kidA, items: [] })).status).toBe(400);
    expect((await call(parent, "POST", "/api/award", { kidId: kidA, items: [{ delta: 0 }] })).status).toBe(400);
    expect((await call(parent, "POST", "/api/award", { kidId: "nope", items: [{ delta: 3 }] })).status).toBe(404);
    const adj = await call(parent, "POST", "/api/award", { kidId: kidB, items: [{ delta: -3 }] });
    expect(adj.json.entries[0].reason).toBe("Adjustment");
    live.ws!.close();
  });

  it("undoes an entry idempotently", async () => {
    const before = (await call(parent, "GET", "/api/state")).json as AppState;
    const deduct = before.recent.find((e) => e.kind === "deduct")!;
    const r1 = await call(parent, "POST", `/api/ledger/${deduct.id}/undo`);
    expect(r1.status).toBe(200);
    const ava = (r1.json as AppState).kids.find((k) => k.id === kidA)!;
    expect(ava.balance).toBe(40);
    expect((r1.json as AppState).recent.find((e) => e.id === deduct.id)!.undone).toBe(true);
    const r2 = await call(parent, "POST", `/api/ledger/${deduct.id}/undo`);
    expect(r2.json.kids.find((k: any) => k.id === kidA).balance).toBe(40);
    expect((await call(parent, "POST", "/api/ledger/nope/undo")).status).toBe(404);
  });

  it("pages the ledger", async () => {
    const all = await call(parent, "GET", `/api/ledger?kidId=${kidA}`);
    expect(all.json.entries).toHaveLength(5);
    const page = await call(parent, "GET", `/api/ledger?kidId=${kidA}&limit=2`);
    expect(page.json.entries).toHaveLength(2);
    expect((await call(parent, "GET", `/api/ledger?limit=500`)).status).toBe(400);
  });

  it("pages without losing entries that share one award", async () => {
    const award = await call(parent, "POST", "/api/award", { kidId: kidB, items: [{ delta: 1, count: 3 }] });
    const ids = (award.json as AwardRes).entries.map((e) => e.id).reverse(); // newest first
    const p1 = await call(parent, "GET", `/api/ledger?kidId=${kidB}&limit=2`);
    expect(p1.json.entries.map((e: any) => e.id)).toEqual(ids.slice(0, 2));
    const p2 = await call(parent, "GET", `/api/ledger?kidId=${kidB}&limit=2&before=${p1.json.entries[1].createdAt}`);
    expect(p2.json.entries[0].id).toBe(ids[2]);
  });

  it("refuses a redeem without enough points, then allows one with enough", async () => {
    const st = (await call(parent, "GET", "/api/state")).json as AppState;
    const movie = st.rewards.find((r) => r.cost === 300)!;
    const r = await call(parent, "POST", "/api/redeem", { kidId: kidA, rewardId: movie.id });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe("insufficient_points");

    await call(parent, "POST", "/api/award", { kidId: kidA, items: [{ delta: 300, reason: "Grandma bonus" }] });
    const ok = await call(parent, "POST", "/api/redeem", { kidId: kidA, rewardId: movie.id });
    expect(ok.status).toBe(200);
    expect(ok.json.entries[0]).toMatchObject({ delta: -300, kind: "redeem", rewardId: movie.id, reason: "Redeemed Pick movie night film" });
    expect(ok.json.state.kids.find((k: any) => k.id === kidA).balance).toBe(40);
  });

  it("manages chores and rewards", async () => {
    let r = await call(parent, "POST", "/api/chores", { title: "Water plants", points: 5, kind: "earn", icon: "plant" });
    const plant = (r.json as AppState).chores.at(-1)!;
    expect(plant).toMatchObject({ title: "Water plants", active: true, sortOrder: 10 });
    r = await call(parent, "PATCH", `/api/chores/${plant.id}`, { active: false });
    expect(r.json.chores.at(-1).active).toBe(false);
    expect((await call(parent, "POST", "/api/award", { kidId: kidA, items: [{ choreId: plant.id }] })).status).toBe(400);
    r = await call(parent, "DELETE", `/api/chores/${plant.id}`);
    expect(r.json.chores).toHaveLength(10);
    r = await call(parent, "POST", "/api/rewards", { title: "Pizza night", cost: 500, icon: "pizza" });
    const pizza = (r.json as AppState).rewards.at(-1)!;
    r = await call(parent, "PATCH", `/api/rewards/${pizza.id}`, { cost: 450 });
    expect(r.json.rewards.at(-1).cost).toBe(450);
    expect((await call(parent, "DELETE", `/api/rewards/${pizza.id}`)).json.rewards).toHaveLength(5);
    r = await call(parent, "PATCH", "/api/family", { name: "Testers!", soundsOn: false });
    expect(r.json.family).toMatchObject({ name: "Testers!", soundsOn: false });
  });

  let deviceToken: string;
  let deviceId: string;

  it("pairs a TV: start → pending → claim → paired once", async () => {
    const tv: Client = {};
    const start = await call(tv, "POST", "/api/pair/start");
    const p: PairStartRes = start.json;
    expect(p.code).toMatch(new RegExp(`^[${PAIR_ALPHABET}]{6}$`));
    expect(p.expiresAt - Date.now()).toBeGreaterThan(9 * 60 * 1000);
    expect((await call(tv, "GET", `/api/pair/${p.pairingId}`)).json).toEqual({ status: "pending" });

    expect((await call(anon, "POST", "/api/pair/claim", { code: p.code, name: "TV" })).status).toBe(401);
    expect((await call(parent, "POST", "/api/pair/claim", { code: "ZZZ-ZZZ", name: "TV" })).status).toBe(404);
    const typed = `${p.code.slice(0, 3)}-${p.code.slice(3)}`.toLowerCase();
    const claim = await call(parent, "POST", "/api/pair/claim", { code: typed, name: "Living room TV" });
    expect(claim.status).toBe(200);
    const device: Device = claim.json.device;
    expect(device).toMatchObject({ name: "Living room TV", lastSeenAt: null });
    expect((await call(parent, "POST", "/api/pair/claim", { code: p.code, name: "Again" })).status).toBe(404);

    const poll = await call(tv, "GET", `/api/pair/${p.pairingId}`);
    expect(poll.json).toMatchObject({ status: "paired", deviceId: device.id });
    deviceToken = poll.json.deviceToken;
    deviceId = device.id;
    expect(deviceToken.length).toBeGreaterThan(30);
    expect((await call(tv, "GET", `/api/pair/${p.pairingId}`)).json).toEqual({ status: "expired" });

    const list = await call(parent, "GET", "/api/devices");
    expect(list.json.devices.map((d: Device) => d.id)).toEqual([device.id]);
  });

  it("lets a device read but never write", async () => {
    const tv: Client = { bearer: deviceToken };
    const st = await call(tv, "GET", "/api/state");
    expect(st.status).toBe(200);
    expect(st.json.kids).toHaveLength(2);
    expect((await call(tv, "GET", "/api/session")).json).toEqual({ authed: false });

    const writes: [string, string, unknown?][] = [
      ["POST", "/api/award", { kidId: kidA, items: [{ delta: 1000 }] }],
      ["POST", "/api/redeem", { kidId: kidA, rewardId: "x" }],
      ["POST", "/api/kids", { name: "Hax", avatar: "cat", color: "#FF6B5B" }],
      ["DELETE", `/api/kids/${kidA}`],
      ["PATCH", "/api/family", { name: "pwned" }],
      ["POST", "/api/pair/claim", { code: "AAAAAA", name: "x" }],
      ["GET", "/api/devices"],
      ["GET", "/api/ledger"],
      ["DELETE", `/api/devices/${deviceId}`],
    ];
    for (const [m, path, b] of writes) {
      const r = await call(tv, m, path, b);
      expect([m, path, r.status, r.json?.error]).toEqual([m, path, 403, "forbidden"]);
    }
    const listed = await call(parent, "GET", "/api/devices");
    expect(listed.json.devices[0].lastSeenAt).toBeTypeOf("number");
  });

  it("streams to a device via ?token= and revokes it", async () => {
    const live = await openLive({}, `?token=${encodeURIComponent(deviceToken)}`);
    expect(live.res.status).toBe(101);
    await live.until(() => live.messages.length >= 1);
    expect((live.messages[0] as any).state.family.name).toBe("Testers!");

    live.ws!.send("ping");
    await live.until(() => live.messages.includes("pong"));

    expect((await openLive({})).res.status).toBe(401);
    const notUpgrade = await call({ bearer: deviceToken }, "GET", "/api/live");
    expect(notUpgrade.status).toBe(426);

    expect((await call(parent, "DELETE", `/api/devices/${deviceId}`)).json).toEqual({ ok: true });
    await live.until(() => live.messages.some((m) => typeof m !== "string" && m.type === "revoked"));
    await live.until(() => live.closed !== null);
    expect(live.closed!.code).toBe(4001);
    expect((await call({ bearer: deviceToken }, "GET", "/api/state")).status).toBe(401);
  });

  it("changes the PIN", async () => {
    expect((await call(parent, "POST", "/api/family/pin", { currentPin: "0000", newPin: "4321" })).status).toBe(401);
    expect((await call(parent, "POST", "/api/family/pin", { currentPin: "1234", newPin: "4321" })).json).toEqual({ ok: true });
    expect((await call({}, "POST", "/api/login", { pin: "4321" })).status).toBe(200);
  });

  it("deletes a kid with their ledger", async () => {
    const r = await call(parent, "DELETE", `/api/kids/${kidB}`);
    expect(r.json.kids.map((k: any) => k.id)).toEqual([kidA]);
    expect((await call(parent, "GET", `/api/ledger?kidId=${kidB}`)).json.entries).toEqual([]);
  });
});
