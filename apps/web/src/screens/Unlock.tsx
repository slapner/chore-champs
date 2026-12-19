import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure } from "../api/client";
import { markUnlocked } from "../api/session";
import { Avatar } from "../components/Avatar";
import { StarMark, UiIcon } from "../components/Icon";

export function Wordmark({ size = 34 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size }}>
      <StarMark size={Math.round(size * 0.75)} />
      Chore Champs
    </span>
  );
}

export function MascotTrio() {
  return (
    <div className="trio" aria-hidden="true">
      <Avatar avatar="fox" color="#FF6B5B" size={68} backdrop="#FFE6E3" />
      <Avatar avatar="owl" color="#FFC23C" size={68} backdrop="#FFF3D6" />
      <Avatar avatar="whale" color="#3BB4EE" size={68} backdrop="#DFF2FC" />
    </div>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"] as const;

export function UnlockScreen() {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  const submit = useCallback(async (p: string) => {
    setBusy(true);
    setError(null);
    try {
      await api("/login", { method: "POST", body: { pin: p }, noAuthRedirect: true });
      markUnlocked();
    } catch (e) {
      setPin("");
      if (e instanceof ApiFailure && e.status === 429) {
        setError("Too many tries. Take a break and try again in 15 minutes.");
      } else if (e instanceof ApiFailure && (e.status === 401 || e.status === 400 || e.status === 403)) {
        setError("That's not the PIN. Try again.");
      } else {
        setError(e instanceof ApiFailure ? e.message : "Something went wrong.");
      }
      setShake((s) => s + 1);
      navigator.vibrate?.(80);
    } finally {
      setBusy(false);
    }
  }, []);

  const press = useCallback(
    (k: string) => {
      if (busy) return;
      if (k === "back") {
        setPin(pin.slice(0, -1));
        return;
      }
      if (pin.length >= 4) return;
      const next = pin + k;
      setPin(next);
      if (next.length === 4) void submit(next);
    },
    [busy, pin, submit],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  return (
    <main className="unlock">
      <MascotTrio />
      <h1 className="unlock__brand">
        <Wordmark size={34} />
      </h1>
      <p className="unlock__lead">Parents only — enter your PIN</p>

      <div key={shake} className={"pin-dots" + (shake ? " is-shaking" : "")} role="img" aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={"pin-dot" + (i < pin.length ? " is-filled" : "")} />
        ))}
      </div>
      <p className={"unlock__hint" + (error ? " is-error" : "")} role={error ? "alert" : undefined}>
        {error ?? (busy ? "Checking…" : "4 digits")}
      </p>

      <div className="keypad">
        {KEYS.map((k, i) =>
          k === "" ? (
            <span key={"blank" + i} />
          ) : (
            <button
              key={k}
              type="button"
              className={"key" + (k === "back" ? " key--plain" : "")}
              onClick={() => press(k)}
              aria-label={k === "back" ? "Delete digit" : k}
              disabled={busy}
            >
              {k === "back" ? <UiIcon name="backspace" size={26} /> : k}
            </button>
          ),
        )}
      </div>
    </main>
  );
}
