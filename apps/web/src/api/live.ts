import { useEffect } from "react";
import type { LiveMessage } from "../../shared/contract";
import { mockEnabled } from "./client";
import { applyState, invalidateLedger, queryClient, STATE_KEY } from "./state";

const PING_MS = 25_000;
const MAX_BACKOFF_MS = 30_000;

/**
 * Keeps a WebSocket to /api/live open while `enabled` (i.e. the parent is unlocked).
 * Every {type:"state"} push replaces the ["state"] cache, so several parent phones stay in sync.
 */
export function useLive(enabled: boolean) {
  useEffect(() => {
    if (!enabled || mockEnabled) return;

    let ws: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      clearTimeout(retryTimer);
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const sock = new WebSocket(`${proto}//${location.host}/api/live`);
      ws = sock;

      sock.onopen = () => {
        attempt = 0;
        clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (sock.readyState === WebSocket.OPEN) sock.send("ping");
        }, PING_MS);
      };

      sock.onmessage = (ev) => {
        if (typeof ev.data !== "string" || ev.data === "pong") return;
        let msg: LiveMessage;
        try {
          msg = JSON.parse(ev.data) as LiveMessage;
        } catch {
          return;
        }
        if (msg.type === "state") {
          applyState(msg.state);
          invalidateLedger();
        }
      };

      sock.onclose = () => {
        clearInterval(pingTimer);
        if (ws === sock) ws = null;
        if (disposed) return;
        // Exponential backoff with jitter, capped.
        const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
        attempt = Math.min(attempt + 1, 6);
        retryTimer = setTimeout(connect, delay);
      };

      sock.onerror = () => sock.close();
    };

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void queryClient.invalidateQueries({ queryKey: STATE_KEY });
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        attempt = 0;
        connect();
      }
    };
    const onOnline = () => {
      attempt = 0;
      if (!ws) connect();
    };

    connect();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      disposed = true;
      clearInterval(pingTimer);
      clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      const s = ws;
      ws = null;
      if (s) {
        s.onclose = null;
        s.onmessage = null;
        s.onerror = null;
        s.close();
      }
    };
  }, [enabled]);
}
