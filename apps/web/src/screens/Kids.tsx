import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AVATARS, KID_COLORS, type Avatar as AvatarKey, type Kid } from "../../shared/contract";
import { errorMessage } from "../api/client";
import { useAppState, useStateMutation } from "../api/state";
import { Avatar, AVATAR_LABELS } from "../components/Avatar";
import { UiIcon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { ConfirmSheet, TopBar } from "../components/ui";
import { fmtPts } from "../lib/format";
import { kidVars } from "../lib/kid";

const COLOR_NAMES: Record<string, string> = {
  coral: "Coral",
  sunflower: "Sunflower",
  sky: "Sky",
  mint: "Mint",
  grape: "Grape",
  bubblegum: "Bubblegum",
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function useBack(fallback: string) {
  const navigate = useNavigate();
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}

export function KidsScreen() {
  const { data } = useAppState();
  const back = useBack("/settings");
  if (!data) return null;
  return (
    <main className="screen">
      <TopBar title="Kids" back={back} />
      {data.kids.length === 0 ? (
        <p className="muted-box">No kids yet.</p>
      ) : (
        <ul className="list-card">
          {data.kids.map((k) => (
            <li key={k.id} className="list-row">
              <Link to={`/kids/${k.id}`} className="list-row__main">
                <Avatar avatar={k.avatar} color={k.color} size={44} />
                <span className="list-row__text">
                  <span className="list-row__title">{k.name}</span>
                  <span className="list-row__sub">{fmtPts(k.balance)} pts</span>
                </span>
                <UiIcon name="chevron" size={20} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to="/kids/new" className="btn btn--ink btn--lg btn--block spaced">
        <UiIcon name="plus" size={20} strokeWidth={3} />
        Add a kid
      </Link>
    </main>
  );
}

export function KidEditScreen() {
  const { kidId } = useParams();
  const { data } = useAppState();
  const kid = kidId ? (data?.kids.find((k) => k.id === kidId) ?? null) : null;
  if (!data) return null;
  if (kidId && !kid) {
    return (
      <main className="screen">
        <TopBar title="Edit kid" back={() => history.back()} />
        <p className="muted-box">This kid was removed.</p>
      </main>
    );
  }
  return <KidForm key={kid?.id ?? "new"} kid={kid} taken={data.kids.filter((k) => k.id !== kid?.id)} />;
}

function KidForm({ kid, taken }: { kid: Kid | null; taken: Kid[] }) {
  const navigate = useNavigate();
  const back = useBack(kid ? "/kids" : "/");
  const toast = useToast();
  const usedColors = new Set(taken.map((k) => k.color.toLowerCase()));
  const firstFree = Object.values(KID_COLORS).find((c) => !usedColors.has(c.toLowerCase())) ?? KID_COLORS.coral;
  const usedAvatars = new Set(taken.map((k) => k.avatar));
  const [name, setName] = useState(kid?.name ?? "");
  const [avatar, setAvatar] = useState<AvatarKey>(kid?.avatar ?? AVATARS.find((a) => !usedAvatars.has(a)) ?? "fox");
  const [color, setColor] = useState<string>(kid?.color ?? firstFree);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useStateMutation((b: { name: string; avatar: AvatarKey; color: string }) =>
    kid ? { path: `/kids/${kid.id}`, method: "PATCH", body: b } : { path: "/kids", method: "POST", body: b },
  );
  const del = useStateMutation(() => ({ path: `/kids/${kid!.id}`, method: "DELETE" }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("What’s their name?");
    setError(null);
    save.mutate(
      { name: n, avatar, color },
      {
        onSuccess: () => {
          toast({ message: kid ? "Saved" : `Welcome, ${n}!`, color });
          back();
        },
        onError: (er) => setError(errorMessage(er)),
      },
    );
  };

  return (
    <main className="screen kid-edit" style={kidVars(color)}>
      <TopBar title={kid ? "Edit kid" : "Add a kid"} back={back} />
      <form onSubmit={submit} noValidate>
        <div className="kid-edit__hero">
          <Avatar avatar={avatar} color={color} size={132} backdrop="var(--kid-tint)" ring label={`${AVATAR_LABELS[avatar]} character`} />
        </div>
        <label className="field">
          <span className="field__label">Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="First name or nickname" autoComplete="off" autoCapitalize="words" />
        </label>

        <div className="field">
          <span className="field__label" id="char-label">
            Character
          </span>
          <div className="avatar-grid" role="radiogroup" aria-labelledby="char-label">
            {AVATARS.map((a) => (
              <button key={a} type="button" role="radio" aria-checked={avatar === a} className={"avatar-choice" + (avatar === a ? " is-on" : "")} onClick={() => setAvatar(a)}>
                <Avatar avatar={a} color={color} size={52} />
                <span>{AVATAR_LABELS[a]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label" id="color-label">
            Color
          </span>
          <div className="swatches" role="radiogroup" aria-labelledby="color-label">
            {Object.entries(KID_COLORS).map(([key, hex]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={same(color, hex)}
                aria-label={COLOR_NAMES[key] + (usedColors.has(hex.toLowerCase()) ? " (used by another kid)" : "")}
                className={"swatch" + (same(color, hex) ? " is-on" : "")}
                style={{ background: hex }}
                onClick={() => setColor(hex)}
              >
                {same(color, hex) && <UiIcon name="check" size={22} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="help is-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--ink btn--lg btn--block" disabled={save.isPending}>
          {save.isPending ? "Saving…" : kid ? "Save" : `Add ${name.trim() || "kid"}`}
        </button>
        {kid && (
          <button type="button" className="btn btn--text-danger btn--block" onClick={() => setConfirm(true)}>
            Remove kid
          </button>
        )}
      </form>

      {kid && (
        <ConfirmSheet
          open={confirm}
          title={`Remove ${kid.name}?`}
          body={
            <p>
              This deletes {kid.name}’s {fmtPts(kid.balance)} points and their whole history. It can’t be undone.
            </p>
          }
          confirmLabel={`Remove ${kid.name}`}
          busy={del.isPending}
          onClose={() => setConfirm(false)}
          onConfirm={() =>
            del.mutate(undefined, {
              onSuccess: () => {
                toast({ message: `${kid.name} removed`, tone: "info" });
                navigate("/kids", { replace: true });
              },
              onError: (er) => {
                setConfirm(false);
                setError(errorMessage(er));
              },
            })
          }
        />
      )}
    </main>
  );
}
