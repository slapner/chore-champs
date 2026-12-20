import { describe, expect, it } from "vitest";
import type { AppState, AwardRes, CelebrateEvent, PairStartRes } from "../shared/contract.ts";
import { call, openLive, type Client } from "./helpers.ts";

const bal = (s: AppState, id: string) => s.kids.find((k) => k.id === id)!.balance;
const celebrates = (msgs: unknown[]) =>
  msgs.flatMap((m: any) => (typeof m !== "string" && m.type === "celebrate" ? [m.event as CelebrateEvent] : []));

// Multi-kid awards and the team goal. One shared D1 for this file, run in order.
describe("multi-kid award and team goal", { concurrent: false }, () => {
  const parent: Client = {};
  let state: AppState;
  let a: string, b: string, c: string;

  it("sets up a family with three kids", async () => {
    expect((await call(parent, "POST", "/api/setup", { familyName: "Team", pin: "1234", timeZone: "UTC" })).status).toBe(200);
    for (const [name, avatar, color] of [["Kid A", "fox", "#FF6B5B"], ["Kid B", "owl", "#3BB4EE"], ["Kid C", "cat", "#3DCB8C"]]) {
      state = (await call(parent, "POST", "/api/kids", { name, avatar, color })).json;
    }
    [a, b, c] = state.kids.map((k) => k.id) as [string, string, string];
    expect(state.teamGoal).toBeNull();
  });

  it("awards the same items to several kids with one celebrate", async () => {
    const live = await openLive(parent);
    await live.until(() => live.messages.length >= 1);
    const bed = state.chores.find((ch) => ch.title === "Make bed")!;
    const r = await call(parent, "POST", "/api/award", { kidIds: [c, a], items: [{ choreId: bed.id, count: 2 }, { delta: 5, reason: "Teamwork" }] });
    expect(r.status).toBe(200);
    const res: AwardRes = r.json;
    expect(res.entries.map((e) => [e.kidId, e.delta, e.reason, e.goalId])).toEqual([
      [c, 10, "Make bed", null], [c, 10, "Make bed", null], [c, 5, "Teamwork", null],
      [a, 10, "Make bed", null], [a, 10, "Make bed", null], [a, 5, "Teamwork", null],
    ]);
    const times = res.entries.map((e) => e.createdAt);
    expect(times).toEqual([...times].sort((x, y) => x - y));
    expect(new Set(times).size).toBe(times.length);
    expect([bal(res.state, a), bal(res.state, b), bal(res.state, c)]).toEqual([25, 0, 25]);
    expect(res.state.kids.find((k) => k.id === a)!.weekEarned).toBe(25);

    await live.until(() => live.messages.length >= 3);
    const [cel, st] = live.messages.slice(1) as any[];
    expect(cel.type).toBe("celebrate");
    expect(cel.event).toMatchObject({ kidId: c, kind: "earn", delta: 25, newBalance: 25 });
    expect(cel.event.reasons).toEqual(["Make bed", "Make bed", "Teamwork"]);
    expect(cel.event.kids).toEqual([{ kidId: c, newBalance: 25 }, { kidId: a, newBalance: 25 }]);
    expect(cel.event.goal).toBeUndefined();
    expect(st.type).toBe("state");
    expect(live.messages).toHaveLength(3);

    // Single kidId still works and fills kids with one entry.
    const one = await call(parent, "POST", "/api/award", { kidId: b, items: [{ delta: 40 }] });
    expect(one.status).toBe(200);
    expect(bal(one.json.state, b)).toBe(40);
    await live.until(() => live.messages.length >= 5);
    expect((live.messages[3] as any).event).toMatchObject({ kidId: b, delta: 40, newBalance: 40, kids: [{ kidId: b, newBalance: 40 }] });
    live.ws!.close();
  });

  it("validates kid lists and rejects unknown kids without writing", async () => {
    const before = (await call(parent, "GET", "/api/ledger")).json.entries.length;
    const bad: unknown[] = [
      { items: [{ delta: 1 }] },
      { kidId: a, kidIds: [b], items: [{ delta: 1 }] },
      { kidIds: [], items: [{ delta: 1 }] },
      { kidIds: [a, a], items: [{ delta: 1 }] },
      { kidIds: Array.from({ length: 21 }, (_, i) => `k${i}`), items: [{ delta: 1 }] },
    ];
    for (const body of bad) expect((await call(parent, "POST", "/api/award", body)).status).toBe(400);
    const missing = await call(parent, "POST", "/api/award", { kidIds: [a, "nope"], items: [{ delta: 1 }] });
    expect(missing.status).toBe(404);
    // 3 kids × 34 = 102 entries > 100 cap.
    const big = await call(parent, "POST", "/api/award", { kidIds: [a, b, c], items: [{ delta: 1, count: 17 }, { delta: 2, count: 17 }] });
    expect(big.status).toBe(400);
    expect((await call(parent, "GET", "/api/ledger")).json.entries.length).toBe(before);
  });

  it("redeem fills kids", async () => {
    const live = await openLive(parent);
    await live.until(() => live.messages.length >= 1);
    const rw = (await call(parent, "POST", "/api/rewards", { title: "Sticker", cost: 5, icon: "star" })).json.rewards.at(-1);
    const r = await call(parent, "POST", "/api/redeem", { kidId: b, rewardId: rw.id });
    expect(r.json.entries[0].goalId).toBeNull();
    await live.until(() => celebrates(live.messages).length >= 1);
    expect(celebrates(live.messages)[0]).toMatchObject({ kind: "redeem", kidId: b, newBalance: 35, kids: [{ kidId: b, newBalance: 35 }] });
    live.ws!.close();
  });

  let goalId: string;

  it("creates one open goal at a time", async () => {
    expect((await call(parent, "POST", "/api/goal", { title: " ", icon: "star", target: 10 })).status).toBe(400);
    expect((await call(parent, "POST", "/api/goal", { title: "Zoo", icon: "unicorn", target: 10 })).status).toBe(400);
    expect((await call(parent, "POST", "/api/goal", { title: "Zoo", icon: "star", target: 0 })).status).toBe(400);
    expect((await call(parent, "POST", "/api/goal", { title: "Zoo", icon: "star", target: 100_001 })).status).toBe(400);
    const r = await call(parent, "POST", "/api/goal", { title: "  Trip to the zoo ", icon: "star", target: 60 });
    expect(r.status).toBe(200);
    const g = (r.json as AppState).teamGoal!;
    expect(g).toMatchObject({ title: "Trip to the zoo", icon: "star", target: 60, saved: 0, byKid: [], completedAt: null });
    goalId = g.id;
    const dup = await call(parent, "POST", "/api/goal", { title: "Another", icon: "gift", target: 5 });
    expect([dup.status, dup.json.error]).toEqual([409, "goal_exists"]);

    const p = await call(parent, "PATCH", `/api/goal/${goalId}`, { target: 50, icon: "gift" });
    expect(p.json.teamGoal).toMatchObject({ target: 50, icon: "gift", title: "Trip to the zoo" });
    expect((await call(parent, "PATCH", "/api/goal/nope", { target: 5 })).status).toBe(404);
  });

  it("contributes from several kids and celebrates with the goal", async () => {
    const live = await openLive(parent);
    await live.until(() => live.messages.length >= 1);
    // Balances: a 25, b 35, c 25.
    const r = await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidIds: [b, a], points: 20 });
    expect(r.status).toBe(200);
    const res: AwardRes = r.json;
    expect(res.entries.map((e) => [e.kidId, e.delta, e.kind, e.goalId, e.reason])).toEqual([
      [b, -20, "goal", goalId, "Team goal: Trip to the zoo"],
      [a, -20, "goal", goalId, "Team goal: Trip to the zoo"],
    ]);
    expect([bal(res.state, a), bal(res.state, b), bal(res.state, c)]).toEqual([5, 15, 25]);
    expect(res.state.kids.find((k) => k.id === a)!.weekEarned).toBe(25); // unaffected
    expect(res.state.teamGoal).toMatchObject({ saved: 40, target: 50 });
    expect(res.state.teamGoal!.byKid.map((x) => x.points)).toEqual([20, 20]);

    await live.until(() => live.messages.length >= 3);
    const ev = celebrates(live.messages)[0]!;
    expect(ev).toMatchObject({ kidId: b, kind: "goal", delta: -20, newBalance: 15, reasons: ["Team goal: Trip to the zoo"] });
    expect(ev.kids).toEqual([{ kidId: b, newBalance: 15 }, { kidId: a, newBalance: 5 }]);
    expect(ev.goal).toEqual({ id: goalId, title: "Trip to the zoo", icon: "gift", saved: 40, target: 50, reached: false });

    const more = await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidId: c, points: 15 });
    // Points desc, ties in kid sort order (a before b).
    expect(more.json.state.teamGoal.byKid).toEqual([{ kidId: a, points: 20 }, { kidId: b, points: 20 }, { kidId: c, points: 15 }]);
    await live.until(() => celebrates(live.messages).length >= 2);
    expect(celebrates(live.messages)[1]!.goal).toMatchObject({ saved: 55, reached: true });
    live.ws!.close();
  });

  it("is all-or-nothing when any kid is short", async () => {
    // Balances: a 5, b 15, c 10.
    const before = (await call(parent, "GET", "/api/state")).json as AppState;
    const r = await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidIds: [b, c, a], points: 10 });
    expect([r.status, r.json.error]).toEqual([400, "insufficient_points"]);
    const after = (await call(parent, "GET", "/api/state")).json as AppState;
    expect(after.kids.map((k) => k.balance)).toEqual(before.kids.map((k) => k.balance));
    expect(after.teamGoal!.saved).toBe(55);
    expect(after.recent[0]!.id).toBe(before.recent[0]!.id);

    expect((await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidIds: [a, "nope"], points: 1 })).status).toBe(404);
    expect((await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidId: a, points: 0 })).status).toBe(400);
    expect((await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidIds: [a, a], points: 1 })).status).toBe(400);
    expect((await call(parent, "POST", "/api/goal/nope/contribute", { kidId: a, points: 1 })).status).toBe(404);
  });

  it("refunds a kid when a contribution is undone", async () => {
    const st = (await call(parent, "GET", "/api/state")).json as AppState;
    const entry = st.recent.find((e) => e.kind === "goal" && e.kidId === c)!;
    const r = await call(parent, "POST", `/api/ledger/${entry.id}/undo`);
    expect(bal(r.json, c)).toBe(25);
    expect(r.json.teamGoal.saved).toBe(40);
    expect(r.json.teamGoal.byKid.map((x: any) => x.kidId).sort()).toEqual([a, b].sort());
  });

  it("deletes the open goal and refunds every kid", async () => {
    const r = await call(parent, "DELETE", `/api/goal/${goalId}`);
    expect(r.status).toBe(200);
    const s = r.json as AppState;
    expect(s.teamGoal).toBeNull();
    expect([bal(s, a), bal(s, b), bal(s, c)]).toEqual([25, 35, 25]);
    expect(s.recent.filter((e) => e.kind === "goal").every((e) => e.undone)).toBe(true);
    expect((await call(parent, "DELETE", `/api/goal/${goalId}`)).status).toBe(404);
    expect((await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidId: a, points: 1 })).status).toBe(404);
  });

  it("completes a goal: points stay spent and a new goal can open", async () => {
    goalId = (await call(parent, "POST", "/api/goal", { title: "Pizza party", icon: "pizza", target: 30 })).json.teamGoal.id;
    await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidIds: [a, b, c], points: 10 });
    const r = await call(parent, "POST", `/api/goal/${goalId}/complete`);
    expect(r.status).toBe(200);
    const s = r.json as AppState;
    expect(s.teamGoal).toBeNull();
    expect([bal(s, a), bal(s, b), bal(s, c)]).toEqual([15, 25, 15]);
    expect((await call(parent, "POST", `/api/goal/${goalId}/complete`)).status).toBe(200); // idempotent
    expect((await call(parent, "POST", "/api/goal/nope/complete")).status).toBe(404);
    expect((await call(parent, "PATCH", `/api/goal/${goalId}`, { target: 5 })).status).toBe(404);
    expect((await call(parent, "DELETE", `/api/goal/${goalId}`)).status).toBe(404);
    expect((await call(parent, "POST", `/api/goal/${goalId}/contribute`, { kidId: a, points: 1 })).status).toBe(404);
    const next = await call(parent, "POST", "/api/goal", { title: "Bowling", icon: "game", target: 100 });
    expect(next.json.teamGoal).toMatchObject({ title: "Bowling", saved: 0 });
    goalId = next.json.teamGoal.id;
  });

  it("does not let a device touch goals", async () => {
    const start: PairStartRes = (await call({}, "POST", "/api/pair/start")).json;
    await call(parent, "POST", "/api/pair/claim", { code: start.code, name: "TV" });
    const token = (await call({}, "GET", `/api/pair/${start.pairingId}`)).json.deviceToken as string;
    const tv: Client = { bearer: token };
    expect((await call(tv, "GET", "/api/state")).json.teamGoal).toMatchObject({ title: "Bowling" });
    const writes: [string, string, unknown?][] = [
      ["POST", "/api/goal", { title: "Hax", icon: "star", target: 1 }],
      ["PATCH", `/api/goal/${goalId}`, { target: 1 }],
      ["POST", `/api/goal/${goalId}/contribute`, { kidId: a, points: 1 }],
      ["POST", `/api/goal/${goalId}/complete`],
      ["DELETE", `/api/goal/${goalId}`],
      ["POST", "/api/award", { kidIds: [a, b], items: [{ delta: 1000 }] }],
    ];
    for (const [m, path, body] of writes) {
      const r = await call(tv, m, path, body);
      expect([m, path, r.status, r.json?.error]).toEqual([m, path, 403, "forbidden"]);
    }
  });
});
