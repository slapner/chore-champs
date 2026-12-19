import type { AppState, CelebrateEvent, LiveMessage } from "../shared/contract.ts";
import type { Env } from "./env.ts";
import { newId } from "./util.ts";

const ROOM = "family";
const ORIGIN = "https://family-room.internal";

export const room = (env: Env) => env.FAMILY_ROOM.get(env.FAMILY_ROOM.idFromName(ROOM));
const enc = (m: LiveMessage) => JSON.stringify(m);

async function post(env: Env, path: string, body: unknown): Promise<Response> {
  return room(env).fetch(`${ORIGIN}${path}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
}

/**
 * Hand a new socket to the room, then send it the current state. Each socket also gets a unique
 * "conn:<id>" tag so the initial snapshot goes only to it. Returns the room's 101 response untouched.
 */
export async function connect(env: Env, tags: string[], state: AppState): Promise<Response> {
  const conn = `conn:${newId()}`;
  const qs = new URLSearchParams([...tags, conn].map((t) => ["tag", t]));
  const res = await room(env).fetch(`${ORIGIN}/connect?${qs}`, { headers: { upgrade: "websocket" } });
  if (res.status === 101) await post(env, "/send", { tag: conn, messages: [enc({ type: "state", state })] });
  return res;
}

/** Push "celebrate" (if any) then "state" to every socket. Never throws: a broadcast failure must not fail a write. */
export async function broadcast(env: Env, state: AppState, celebrate?: CelebrateEvent): Promise<void> {
  const messages: string[] = [];
  if (celebrate) messages.push(enc({ type: "celebrate", event: celebrate }));
  messages.push(enc({ type: "state", state }));
  try {
    await post(env, "/broadcast", { messages });
  } catch (err) {
    console.error("broadcast failed", err);
  }
}

export const deviceTag = (deviceId: string) => `device:${deviceId}`;

/** Tell a revoked device's sockets and close them. */
export async function revokeDevice(env: Env, deviceId: string): Promise<void> {
  try {
    await post(env, "/send", { tag: deviceTag(deviceId), messages: [enc({ type: "revoked" })], close: { code: 4001, reason: "revoked" } });
  } catch (err) {
    console.error("revoke broadcast failed", err);
  }
}

/** Device ids that currently have a live socket. Empty on failure. */
export async function onlineDeviceIds(env: Env): Promise<Set<string>> {
  try {
    const res = await room(env).fetch(`${ORIGIN}/online`);
    const { deviceIds } = await res.json<{ deviceIds: string[] }>();
    return new Set(deviceIds);
  } catch {
    return new Set();
  }
}
