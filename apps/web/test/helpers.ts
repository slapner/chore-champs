import { exports } from "cloudflare:workers";
import type { LiveMessage } from "../shared/contract.ts";

export const BASE = "https://chores.test";

export interface Client {
  cookie?: string;
  bearer?: string;
}

export async function call(client: Client, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const h: Record<string, string> = { ...headers };
  if (body !== undefined) h["content-type"] = "application/json";
  if (client.cookie) h.cookie = client.cookie;
  if (client.bearer) h.authorization = `Bearer ${client.bearer}`;
  const res = await exports.default.fetch(new Request(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }));
  const setCookie = res.headers.get("set-cookie");
  if (setCookie?.startsWith("cc_session=")) {
    const v = setCookie.split(";")[0]!;
    client.cookie = v === "cc_session=" ? undefined : v;
  }
  const text = await res.text();
  let json: any = undefined;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    /* not json */
  }
  return { status: res.status, json, headers: res.headers };
}

/** Open /api/live and collect messages. */
export async function openLive(client: Client, query = "") {
  const h: Record<string, string> = { upgrade: "websocket" };
  if (client.cookie) h.cookie = client.cookie;
  if (client.bearer) h.authorization = `Bearer ${client.bearer}`;
  const res = await exports.default.fetch(new Request(`${BASE}/api/live${query}`, { headers: h }));
  const ws = res.webSocket;
  const messages: (LiveMessage | string)[] = [];
  let closed: { code: number } | null = null;
  const waiters: (() => void)[] = [];
  const wake = () => waiters.splice(0).forEach((w) => w());
  if (ws) {
    ws.accept();
    ws.addEventListener("message", (e: MessageEvent) => {
      const d = e.data as string;
      try {
        messages.push(JSON.parse(d));
      } catch {
        messages.push(d);
      }
      wake();
    });
    ws.addEventListener("close", (e: CloseEvent) => {
      closed = { code: e.code };
      wake();
    });
  }
  async function until(pred: () => boolean, ms = 2000) {
    const end = Date.now() + ms;
    while (!pred()) {
      if (Date.now() > end) throw new Error(`timed out; got ${JSON.stringify(messages.map((m) => (typeof m === "string" ? m : m.type)))}`);
      await new Promise<void>((r) => {
        waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }
  return { res, ws, messages, until, get closed() { return closed; } };
}
