import { useMutation } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { Device, Family } from "../../shared/contract";
import { api, ApiFailure, errorMessage } from "../api/client";
import { lockApp } from "../api/session";
import { queryClient, useAppState, useDevices, useStateMutation } from "../api/state";
import { Avatar } from "../components/Avatar";
import { UiIcon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { ConfirmSheet, Sheet, Toggle, useSheetParam } from "../components/ui";
import { ago } from "../lib/format";

/** Pairing alphabet excludes 0/O/1/I/L. */
const CODE_RE = /[^A-HJKMNP-Z2-9]/g;
const normalizeCode = (v: string) => v.toUpperCase().replace(CODE_RE, "").slice(0, 6);

export function SettingsScreen() {
  const { data } = useAppState();
  const sheet = useSheetParam("sheet");
  const toast = useToast();
  const patchFamily = useStateMutation((b: Partial<Family>) => ({ path: "/family", method: "PATCH", body: b }));
  const [loggingOut, setLoggingOut] = useState(false);

  if (!data) return null;
  const f = data.family;

  const logout = async () => {
    setLoggingOut(true);
    try {
      await api("/logout", { method: "POST", noAuthRedirect: true });
    } catch {
      /* lock locally regardless */
    }
    lockApp();
  };

  return (
    <div className="settings">
      <h1 className="h1 settings__title">Settings</h1>

      <section className="settings-card" aria-label="Family">
        <button type="button" className="settings-row" onClick={() => sheet.open("name")}>
          <span className="settings-row__text">
            <span className="settings-row__label">Family name</span>
            <span className="settings-row__value">{f.name}</span>
          </span>
          <UiIcon name="chevron" size={20} />
        </button>
        <button type="button" className="settings-row" onClick={() => sheet.open("pin")}>
          <span className="settings-row__text">
            <span className="settings-row__label">Parent PIN</span>
            <span className="settings-row__value settings-row__dots" aria-label="hidden">
              ••••
            </span>
          </span>
          <span className="settings-row__action">Change</span>
          <UiIcon name="chevron" size={20} />
        </button>
        <Link to="/kids" className="settings-row">
          <span className="mini-avatars" aria-hidden="true">
            {data.kids.slice(0, 4).map((k) => (
              <Avatar key={k.id} avatar={k.avatar} color={k.color} size={30} />
            ))}
            {data.kids.length === 0 && (
              <span className="mini-avatars__empty">
                <UiIcon name="users" size={20} />
              </span>
            )}
          </span>
          <span className="settings-row__text settings-row__text--inline">Kids</span>
          <span className="settings-row__action">{data.kids.length ? "Manage" : "Add"}</span>
          <UiIcon name="chevron" size={20} />
        </Link>
      </section>

      <PairCard />

      <h2 className="label label--spaced">Connected TVs</h2>
      <DeviceList />

      <section className="settings-card settings-card--row" aria-label="Sounds">
        <UiIcon name="sound" size={24} />
        <span className="settings-row__text">
          <span className="settings-row__value">Sounds</span>
          <span className="settings-row__label settings-row__label--sub">Cheer on the TV when points land</span>
        </span>
        <Toggle
          on={f.soundsOn}
          label="Sounds on the TV"
          disabled={patchFamily.isPending}
          onChange={(soundsOn) => patchFamily.mutate({ soundsOn }, { onError: (e) => toast({ message: errorMessage(e), tone: "error" }) })}
        />
      </section>

      <button type="button" className="btn btn--soft btn--block spaced" onClick={logout} disabled={loggingOut}>
        <UiIcon name="logout" size={20} />
        {loggingOut ? "Logging out…" : "Log out of this phone"}
      </button>
      <p className="help help--center">Time zone: {f.timeZone}</p>

      {sheet.value === "name" && <FamilyNameSheet current={f.name} onClose={sheet.close} />}
      {sheet.value === "pin" && <PinSheet onClose={sheet.close} />}
    </div>
  );
}

function FamilyNameSheet({ current, onClose }: { current: string; onClose: () => void }) {
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const save = useStateMutation((b: { name: string }) => ({ path: "/family", method: "PATCH", body: b }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Pick a family name.");
    save.mutate({ name: n }, { onSuccess: () => (toast({ message: "Family name saved" }), onClose()), onError: (er) => setError(errorMessage(er)) });
  };
  return (
    <Sheet open title="Family name" onClose={onClose}>
      <form onSubmit={submit} className="sheet__form">
        <label className="field">
          <span className="field__label">Shown on the TV</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        {error && (
          <p className="help is-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet__actions">
          <button type="button" className="btn btn--soft" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--ink" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function PinSheet({ onClose }: { onClose: () => void }) {
  const [currentPin, setCurrent] = useState("");
  const [newPin, setNew] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const change = useMutation({
    mutationFn: (b: { currentPin: string; newPin: string }) => api<{ ok: true }>("/family/pin", { method: "POST", body: b, noAuthRedirect: true }),
  });
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 4);
  const ok = /^\d{4}$/.test(currentPin) && /^\d{4}$/.test(newPin) && newPin === again;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (newPin !== again) return setError("The new PINs don’t match.");
    if (!ok) return setError("PINs are 4 digits.");
    change.mutate(
      { currentPin, newPin },
      {
        onSuccess: () => {
          toast({ message: "PIN changed" });
          onClose();
        },
        onError: (er) => {
          if (er instanceof ApiFailure && er.status === 429) setError("Too many tries. Wait 15 minutes.");
          else if (er instanceof ApiFailure && (er.status === 401 || er.status === 400 || er.status === 403)) setError("Current PIN is wrong.");
          else setError(errorMessage(er));
        },
      },
    );
  };

  const pinInput = (label: string, value: string, set: (v: string) => void, auto: string) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input input--pin" value={value} onChange={(e) => set(digits(e.target.value))} inputMode="numeric" type="password" autoComplete={auto} placeholder="••••" />
    </label>
  );

  return (
    <Sheet open title="Change PIN" onClose={onClose}>
      <form onSubmit={submit} className="sheet__form">
        {pinInput("Current PIN", currentPin, setCurrent, "current-password")}
        <div className="grid-2">
          {pinInput("New PIN", newPin, setNew, "new-password")}
          {pinInput("New PIN again", again, setAgain, "new-password")}
        </div>
        {error && (
          <p className="help is-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet__actions">
          <button type="button" className="btn btn--soft" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--ink" disabled={change.isPending || !ok}>
            {change.isPending ? "Saving…" : "Change PIN"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function PairCard() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("Living room TV");
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const claim = useMutation({
    mutationFn: (b: { code: string; name: string }) => api<{ device: Device }>("/pair/claim", { method: "POST", body: b }),
    onSuccess: (r) => {
      queryClient.setQueryData<Device[]>(["devices"], (old) => [...(old ?? []).filter((d) => d.id !== r.device.id), r.device]);
      void queryClient.invalidateQueries({ queryKey: ["devices"] });
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return setError("Type all 6 characters from the TV.");
    setError(null);
    claim.mutate(
      { code, name: name.trim() || "TV" },
      {
        onSuccess: (r) => {
          setCode("");
          toast({ message: `${r.device.name} is connected!` });
        },
        onError: (er) => {
          if (er instanceof ApiFailure && (er.status === 404 || er.code === "not_found")) setError("That code didn’t match. Check the TV — codes expire after 10 minutes.");
          else setError(errorMessage(er));
        },
      },
    );
  };

  const cells = [0, 1, 2, 3, 4, 5];
  return (
    <section className="pair-card" aria-labelledby="pair-title">
      <div className="pair-card__head">
        <span className="pair-card__icon">
          <UiIcon name="tv" size={24} />
        </span>
        <h2 id="pair-title" className="pair-card__title">
          Pair a TV
        </h2>
      </div>
      <p className="pair-card__lead">Open Chore Champs on your Google TV and type the code it shows.</p>
      <form onSubmit={submit}>
        <div className={"code-boxes" + (focused ? " is-focused" : "")} onClick={() => inputRef.current?.focus()}>
          <input
            ref={inputRef}
            className="code-boxes__input"
            value={code}
            onChange={(e) => {
              setError(null);
              setCode(normalizeCode(e.target.value));
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-label="Pairing code from the TV, 6 characters"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            maxLength={7}
          />
          {cells.map((i) => (
            <span key={i} className="code-cell-wrap">
              {i === 3 && <span className="code-dash" aria-hidden="true">–</span>}
              <span className={"code-cell" + (focused && i === Math.min(code.length, 5) ? " is-caret" : "")} aria-hidden="true">
                {code[i] ?? ""}
              </span>
            </span>
          ))}
        </div>
        <label className="field field--dark">
          <span className="field__label">Name this TV</span>
          <input className="input input--dark" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        {error && (
          <p className="help is-error help--on-dark" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--sun btn--lg btn--block" disabled={claim.isPending || code.length !== 6}>
          {claim.isPending ? "Pairing…" : "Pair this TV"}
        </button>
      </form>
    </section>
  );
}

function DeviceList() {
  const devices = useDevices();
  const toast = useToast();
  const [removing, setRemoving] = useState<Device | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`/devices/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: (_r, id) => {
      queryClient.setQueryData<Device[]>(["devices"], (old) => (old ?? []).filter((d) => d.id !== id));
    },
  });

  if (devices.isPending) return <div className="settings-card settings-card--row muted">Loading…</div>;
  if (devices.isError) return <div className="settings-card settings-card--row muted">{errorMessage(devices.error)}</div>;
  if (devices.data.length === 0) return <p className="muted-box">No TVs yet. Pair one above.</p>;

  const now = Date.now();
  return (
    <>
      <ul className="device-list">
        {devices.data.map((d) => {
          const online = d.online ?? (d.lastSeenAt != null && now - d.lastSeenAt < 2 * 60_000);
          return (
            <li key={d.id} className="settings-card settings-card--row">
              <UiIcon name="tv" size={24} />
              <span className="settings-row__text">
                <span className="settings-row__value">{d.name}</span>
                <span className={"device-status" + (online ? " is-online" : "")}>
                  <span className="dot" />
                  {online ? "Online · connected" : d.lastSeenAt ? `Last seen ${ago(d.lastSeenAt, now)}` : "Not connected yet"}
                </span>
              </span>
              <button type="button" className="btn-text-danger" onClick={() => setRemoving(d)}>
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      <ConfirmSheet
        open={removing !== null}
        title={`Remove ${removing?.name ?? "TV"}?`}
        body={<p>The TV goes back to its pairing screen. You can pair it again any time.</p>}
        confirmLabel="Remove TV"
        busy={del.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          del.mutate(removing.id, {
            onSuccess: () => {
              toast({ message: `${removing.name} removed`, tone: "info" });
              setRemoving(null);
            },
            onError: (e) => toast({ message: errorMessage(e), tone: "error" }),
          })
        }
      />
    </>
  );
}
