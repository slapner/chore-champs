import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env.ts";

/**
 * One instance per family (idFromName("family")). Holds hibernatable WebSockets and fans out
 * messages the Worker posts to it. Keeps no D1 access of its own.
 *
 * Internal routes (only reachable through the FAMILY_ROOM binding):
 *   GET  /connect?tag=…&tag=…  (Upgrade: websocket)       → 101 with the client socket
 *   POST /broadcast { messages: string[] }               → send to every socket, in order
 *   GET  /online                                          → { deviceIds } with an open socket
 *   POST /send      { tag, messages, close?: {code, reason} } → only sockets with that tag
 */
export class FamilyRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  override async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;

    if (pathname === "/connect") {
      // The runtime only lets a 101 + WebSocket answer a request that carries "Upgrade: websocket".
      if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("expected upgrade", { status: 426 });
      const pair = new WebSocketPair();
      const [client, server] = [pair[0], pair[1]];
      this.ctx.acceptWebSocket(server, url.searchParams.getAll("tag"));
      return new Response(null, { status: 101, webSocket: client });
    }

    if (pathname === "/online") {
      const ids = new Set<string>();
      for (const ws of this.ctx.getWebSockets()) for (const t of this.ctx.getTags(ws)) if (t.startsWith("device:")) ids.add(t.slice(7));
      return Response.json({ deviceIds: [...ids] });
    }

    if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

    if (pathname === "/broadcast") {
      const { messages } = await req.json<{ messages: string[] }>();
      this.sendAll(this.ctx.getWebSockets(), messages);
      return new Response(null, { status: 204 });
    }

    if (pathname === "/send") {
      const { tag, messages, close } = await req.json<{ tag: string; messages: string[]; close?: { code: number; reason: string } }>();
      const sockets = this.ctx.getWebSockets(tag);
      this.sendAll(sockets, messages);
      if (close) for (const ws of sockets) safe(() => ws.close(close.code, close.reason));
      return new Response(null, { status: 204 });
    }

    return new Response("not found", { status: 404 });
  }

  private sendAll(sockets: WebSocket[], messages: string[]) {
    for (const ws of sockets) for (const m of messages) safe(() => ws.send(m));
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    // "ping" is auto-answered; anything else from clients is ignored (sockets are receive-only).
    if (message === "ping") safe(() => ws.send("pong"));
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    safe(() => ws.close(code === 1005 || code === 1006 ? 1000 : code, reason));
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    safe(() => ws.close(1011, "error"));
  }
}

function safe(fn: () => void) {
  try {
    fn();
  } catch {
    /* socket already closed */
  }
}
