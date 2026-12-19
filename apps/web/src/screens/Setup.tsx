import { useState, type FormEvent } from "react";
import type { SetupReq } from "../../shared/contract";
import { api, ApiFailure, errorMessage } from "../api/client";
import { markUnlocked, SESSION_KEY, SETUP_KEY } from "../api/session";
import { queryClient } from "../api/state";
import { MascotTrio, Wordmark } from "./Unlock";

export function SetupScreen() {
  const [familyName, setFamilyName] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pinOk = /^\d{4}$/.test(pin);
  const match = pin === pin2;
  const canSubmit = familyName.trim().length > 0 && pinOk && match && !busy;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const body: SetupReq = {
      familyName: familyName.trim(),
      pin,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    };
    try {
      await api("/setup", { method: "POST", body, noAuthRedirect: true });
      markUnlocked();
    } catch (err) {
      if (err instanceof ApiFailure && err.code === "already_setup") {
        // Someone finished setup on another phone — go to PIN unlock.
        queryClient.setQueryData(SETUP_KEY, { needsSetup: false });
        void queryClient.invalidateQueries({ queryKey: SESSION_KEY });
        return;
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 4);

  return (
    <main className="setup">
      <MascotTrio />
      <h1 className="unlock__brand">
        <Wordmark size={34} />
      </h1>
      <p className="unlock__lead">Let’s set up your family. Takes 20 seconds.</p>

      <form className="setup__form" onSubmit={submit} noValidate>
        <label className="field">
          <span className="field__label">Family name</span>
          <input
            className="input"
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder="The Champs Crew"
            maxLength={40}
            autoComplete="off"
            required
          />
        </label>
        <div className="grid-2">
          <label className="field">
            <span className="field__label">Parent PIN</span>
            <input
              className="input input--pin"
              value={pin}
              onChange={(e) => setPin(digits(e.target.value))}
              inputMode="numeric"
              type="password"
              autoComplete="new-password"
              placeholder="••••"
              aria-describedby="pin-help"
            />
          </label>
          <label className="field">
            <span className="field__label">PIN again</span>
            <input
              className="input input--pin"
              value={pin2}
              onChange={(e) => setPin2(digits(e.target.value))}
              inputMode="numeric"
              type="password"
              autoComplete="new-password"
              placeholder="••••"
              aria-invalid={pin2.length === 4 && !match}
            />
          </label>
        </div>
        <p id="pin-help" className={"help" + (pin2.length === 4 && !match ? " is-error" : "")}>
          {pin2.length === 4 && !match ? "The PINs don’t match." : "4 digits. Kids shouldn’t know this one."}
        </p>
        {error && (
          <p className="help is-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--ink btn--lg btn--block" disabled={!canSubmit}>
          {busy ? "Setting up…" : "Start Chore Champs"}
        </button>
        <p className="help help--center">We’ll add a few sample chores and rewards you can edit.</p>
      </form>
    </main>
  );
}
