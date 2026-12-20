import { useState, type FormEvent } from "react";
import type { AppState, Icon, Kid, TeamGoal } from "../../shared/contract";
import { ApiFailure, errorMessage } from "../api/client";
import { invalidateLedger, undoEntries, useContribute, useStateMutation } from "../api/state";
import { fmtPts, joinNames, signed } from "../lib/format";
import { kidVars } from "../lib/kid";
import { Avatar } from "./Avatar";
import { ChoreIcon, UiIcon } from "./Icon";
import { IconPicker, useIconAuto } from "./IconPicker";
import { KidToggles } from "./KidToggles";
import { useToast } from "./Toast";
import { ConfirmSheet, gradedPoints, Sheet, Stepper, useSheetParam } from "./ui";

export const GOAL_ICON_ORDER: readonly Icon[] = ["star", "🦁", "🏖️", "🎢", "icecream", "pizza", "film", "🏕️", "game", "gift", "car", "heart"];
const QUICK = [5, 10, 25, 50] as const;
const SUN = "#FFC23C";

/**
 * Team goal card (or a "Start a team goal" invite when there is none) plus its sheets.
 * Drop into any screen that has AppState; sheets are URL-addressable via ?goal=new|edit|chip.
 */
export function TeamGoalSection({ state }: { state: AppState }) {
  const sheet = useSheetParam("goal");
  const goal = state.teamGoal;
  if (state.kids.length === 0) return null;
  const editOpen = sheet.value === "new" || (sheet.value === "edit" && !!goal);

  return (
    <>
      {goal ? <GoalCard goal={goal} kids={state.kids} onChip={() => sheet.open("chip")} onEdit={() => sheet.open("edit")} /> : <StartGoalCard onStart={() => sheet.open("new")} />}

      <GoalSheet key={`${sheet.value ?? "closed"}-${goal?.id ?? "none"}`} open={editOpen} goal={sheet.value === "edit" ? goal : null} onClose={sheet.close} />
      {goal && sheet.value === "chip" && <ChipInSheet key={goal.id} goal={goal} kids={state.kids} onClose={sheet.close} />}
    </>
  );
}

/* ------------------------------------------------------------------ card */

function GoalBar({ goal, kids, big }: { goal: Pick<TeamGoal, "saved" | "target" | "byKid">; kids: Kid[]; big?: boolean }) {
  const byId = new Map(kids.map((k) => [k.id, k]));
  const denom = Math.max(goal.target, goal.saved, 1);
  return (
    <div
      className={"goal-bar" + (big ? " goal-bar--big" : "")}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={goal.target}
      aria-valuenow={Math.min(goal.saved, goal.target)}
      aria-label={`${fmtPts(goal.saved)} of ${fmtPts(goal.target)} points saved`}
    >
      {goal.byKid.map((c) => (
        <span key={c.kidId} className="goal-bar__seg" style={{ width: `${(c.points / denom) * 100}%`, background: byId.get(c.kidId)?.color ?? "#5A6B78" }} />
      ))}
    </div>
  );
}

function GoalCard({ goal, kids, onChip, onEdit }: { goal: TeamGoal; kids: Kid[]; onChip: () => void; onEdit: () => void }) {
  const toast = useToast();
  const byId = new Map(kids.map((k) => [k.id, k]));
  const reached = goal.saved >= goal.target;
  const toGo = Math.max(0, goal.target - goal.saved);
  const pct = Math.round((goal.saved / Math.max(goal.target, 1)) * 100);
  const complete = useStateMutation(() => ({ path: `/goal/${encodeURIComponent(goal.id)}/complete`, method: "POST" }));

  const done = () =>
    complete.mutate(undefined, {
      onSuccess: () => {
        navigator.vibrate?.([30, 60, 30]);
        toast({ message: `You did it! Enjoy ${goal.title}!`, color: SUN, ms: 5000 });
      },
      onError: (e) => toast({ message: errorMessage(e), tone: "error" }),
    });

  return (
    <section className={"goal-card" + (reached ? " is-reached" : "")} aria-label={`Team goal: ${goal.title}`}>
      {reached && <span className="goal-card__confetti" aria-hidden="true" />}
      <div className="goal-card__head">
        <span className="goal-card__icon">
          <ChoreIcon icon={goal.icon} size={28} strokeWidth={2.4} />
        </span>
        <div className="goal-card__titles">
          <p className="goal-card__eyebrow">{reached ? "Goal reached!" : "Team goal"}</p>
          <h2 className="goal-card__title">{goal.title}</h2>
        </div>
        <button type="button" className="icon-btn icon-btn--sm" onClick={onEdit} aria-label={`Edit team goal ${goal.title}`}>
          <UiIcon name="edit" size={18} />
        </button>
      </div>

      <div className="goal-card__nums">
        <span>
          <strong>{fmtPts(goal.saved)}</strong> / {fmtPts(goal.target)} pts
        </span>
        <span className="goal-card__togo">{reached ? `${pct}%` : `${fmtPts(toGo)} to go`}</span>
      </div>
      <GoalBar goal={goal} kids={kids} big />

      {goal.byKid.length > 0 ? (
        <ul className="goal-chips" aria-label="Who chipped in">
          {goal.byKid.map((c) => {
            const k = byId.get(c.kidId);
            return (
              <li key={c.kidId} className="goal-chip" style={kidVars(k?.color ?? "#5A6B78")}>
                {k && <Avatar avatar={k.avatar} color={k.color} size={26} />}
                <span className="goal-chip__name">{k?.name ?? "Removed kid"}</span>
                <span className="goal-chip__pts">{fmtPts(c.points)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="goal-card__hint">Nobody has chipped in yet. Who wants to go first?</p>
      )}

      {reached ? (
        <>
          <p className="goal-card__cheer">The whole crew saved up together. Time to celebrate!</p>
          <button type="button" className="btn btn--ink btn--lg btn--block goal-card__btn" onClick={done} disabled={complete.isPending}>
            <StarBurst />
            {complete.isPending ? "Celebrating…" : "We did it!"}
          </button>
        </>
      ) : (
        <button type="button" className="btn btn--sun btn--lg btn--block goal-card__btn" onClick={onChip}>
          <UiIcon name="plus" size={20} strokeWidth={3} />
          Chip in
        </button>
      )}
    </section>
  );
}

function StarBurst() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill={SUN} stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function StartGoalCard({ onStart }: { onStart: () => void }) {
  return (
    <section className="goal-start" aria-label="Team goal">
      <span className="goal-start__icon" aria-hidden="true">
        <ChoreIcon icon="star" size={30} strokeWidth={2.4} />
      </span>
      <div className="goal-start__body">
        <h2 className="goal-start__title">Save up together</h2>
        <p className="goal-start__sub">Pick something the whole crew wants. Everyone chips in points until you get there.</p>
        <button type="button" className="btn btn--ink goal-start__btn" onClick={onStart}>
          <UiIcon name="plus" size={18} strokeWidth={3} />
          Start a team goal
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ create / edit */

type GoalDraft = { title: string; icon: Icon; target: number };

function GoalSheet({ open, goal, onClose }: { open: boolean; goal: TeamGoal | null; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<GoalDraft>(() => (goal ? { title: goal.title, icon: goal.icon, target: goal.target } : { title: "", icon: "star", target: 500 }));
  const [confirm, setConfirm] = useState<"delete" | "done" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const auto = useIconAuto(goal !== null);
  const save = useStateMutation((d: GoalDraft) => (goal ? { path: `/goal/${encodeURIComponent(goal.id)}`, method: "PATCH", body: d } : { path: "/goal", method: "POST", body: d }));
  const del = useStateMutation(() => ({ path: `/goal/${encodeURIComponent(goal!.id)}`, method: "DELETE" }));
  const complete = useStateMutation(() => ({ path: `/goal/${encodeURIComponent(goal!.id)}/complete`, method: "POST" }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) return setError("Give the goal a name, like “Trip to the zoo”.");
    save.mutate(
      { ...draft, title },
      {
        onSuccess: () => {
          toast({ message: goal ? "Team goal saved" : `Team goal started: ${title}!`, color: SUN });
          onClose();
        },
        onError: (er) => setError(errorMessage(er)),
      },
    );
  };

  return (
    <>
      <Sheet open={open && !confirm} title={goal ? "Edit team goal" : "New team goal"} subtitle={goal ? undefined : "Something to save up for together"} onClose={onClose}>
        <form onSubmit={submit} className="sheet__form">
          <label className="field">
            <span className="field__label">What are you saving for?</span>
            <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value, icon: auto.iconFor(e.target.value, draft.icon) })} maxLength={40} placeholder="Trip to the zoo" />
          </label>
          <div className="field">
            <span className="field__label">Icon</span>
            <IconPicker
              value={draft.icon}
              text={draft.title}
              fallback={GOAL_ICON_ORDER}
              auto={!auto.manual}
              onPick={(icon: Icon) => {
                auto.setManual(true);
                setDraft({ ...draft, icon });
              }}
              onAuto={(top) => {
                auto.setManual(false);
                if (top) setDraft({ ...draft, icon: top });
              }}
            />
          </div>
          <div className="field">
            <span className="field__label">Target</span>
            <Stepper value={draft.target} onChange={(target) => setDraft({ ...draft, target })} min={5} max={100000} next={gradedPoints} label="target points" format={(v) => `${fmtPts(v)} pts`} />
            {goal && goal.saved > 0 && (
              <p className="help">
                {fmtPts(goal.saved)} saved so far{draft.target <= goal.saved ? " — that already reaches this target!" : ""}
              </p>
            )}
          </div>
          {error && (
            <p className="help is-error" role="alert">
              {error}
            </p>
          )}
          <div className="sheet__actions">
            {goal ? (
              <button type="button" className="btn btn--outline-danger" onClick={() => setConfirm("delete")}>
                Delete
              </button>
            ) : (
              <button type="button" className="btn btn--soft" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn--ink" disabled={save.isPending}>
              {save.isPending ? "Saving…" : goal ? "Save goal" : "Start goal"}
            </button>
          </div>
          {goal && (
            <button type="button" className="btn btn--soft btn--block goal-sheet__done" onClick={() => setConfirm("done")}>
              <UiIcon name="check" size={18} strokeWidth={3} />
              Mark as done
            </button>
          )}
        </form>
      </Sheet>
      {goal && (
        <ConfirmSheet
          open={open && confirm === "delete"}
          title={`Delete “${goal.title}”?`}
          body={<p>{goal.saved > 0 ? `The ${fmtPts(goal.saved)} points the kids put in go back to them.` : "Nobody has chipped in yet, so there’s nothing to give back."}</p>}
          confirmLabel={goal.saved > 0 ? "Delete & refund" : "Delete goal"}
          busy={del.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            del.mutate(undefined, {
              onSuccess: () => {
                invalidateLedger();
                toast({ message: goal.saved > 0 ? `Goal deleted. ${fmtPts(goal.saved)} pts went back to the kids.` : "Goal deleted" });
                onClose();
              },
              onError: (er) => {
                setConfirm(null);
                setError(errorMessage(er));
              },
            })
          }
        />
      )}
      {goal && (
        <ConfirmSheet
          open={open && confirm === "done"}
          title={`Finish “${goal.title}”?`}
          body={
            <p>
              {goal.saved >= goal.target ? "You reached it!" : `You’ve saved ${fmtPts(goal.saved)} of ${fmtPts(goal.target)}.`} The goal moves off Home and the points stay spent.
            </p>
          }
          confirmLabel="We did it!"
          danger={false}
          busy={complete.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            complete.mutate(undefined, {
              onSuccess: () => {
                toast({ message: `You did it! Enjoy ${goal.title}!`, color: SUN, ms: 5000 });
                onClose();
              },
              onError: (er) => {
                setConfirm(null);
                setError(errorMessage(er));
              },
            })
          }
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ chip in */

function ChipInSheet({ goal, kids, onClose }: { goal: TeamGoal; kids: Kid[]; onClose: () => void }) {
  const toast = useToast();
  const contribute = useContribute(goal.id);
  const [amount, setAmount] = useState(10);
  const [other, setOther] = useState(false);
  const [otherText, setOtherText] = useState("");
  const [selected, setSelected] = useState<string[]>(() => kids.filter((k) => k.balance >= 10).map((k) => k.id));
  const [error, setError] = useState<string | null>(null);

  const picked = kids.filter((k) => selected.includes(k.id));
  const pts = other ? Math.floor(Number(otherText) || 0) : amount;
  const valid = pts > 0 && pts <= 100000;
  const short = valid ? picked.filter((k) => k.balance < pts) : [];
  const total = valid ? pts * picked.length : 0;
  const after = goal.saved + total;
  const reaches = goal.saved < goal.target && after >= goal.target;
  const canGo = valid && picked.length > 0 && short.length === 0 && !contribute.isPending;

  const go = () => {
    if (!canGo) return;
    setError(null);
    const ids = picked.map((k) => k.id);
    const names = joinNames(picked.map((k) => k.name));
    contribute.mutate(ids.length === 1 ? { kidId: ids[0], points: pts } : { kidIds: ids, points: pts }, {
      onSuccess: (res) => {
        navigator.vibrate?.(reaches ? [30, 60, 30] : 30);
        const entryIds = res.entries.map((e) => e.id);
        toast({
          message: reaches ? `Goal reached! ${names} put in the last points!` : `${names} chipped in ${fmtPts(total)} pts!`,
          color: picked.length === 1 ? picked[0].color : SUN,
          action: { label: "Undo", run: () => undoEntries(entryIds) },
        });
        onClose();
      },
      onError: (e) =>
        setError(e instanceof ApiFailure && e.code === "insufficient_points" ? "Someone doesn’t have enough points for that anymore. Try a smaller amount." : errorMessage(e)),
    });
  };

  const label = !valid
    ? "Pick an amount"
    : picked.length === 0
      ? "Pick who’s chipping in"
      : picked.length > 1
        ? `Chip in ${fmtPts(pts)} each · ${signed(total)}`
        : `Chip in ${fmtPts(pts)}`;

  const hint =
    error ??
    (short.length === 1
      ? `${short[0].name} only has ${fmtPts(short[0].balance)} pts.`
      : short.length > 1
        ? `${joinNames(short.map((k) => k.name))} don’t have ${fmtPts(pts)} pts each.`
        : reaches
          ? "That reaches the goal! Hooray!"
          : total > 0
            ? `${fmtPts(Math.max(0, goal.target - after))} to go after this.`
            : "Points move from each kid’s balance into the goal.");

  return (
    <Sheet
      open
      title="Chip in"
      subtitle={goal.title}
      onClose={onClose}
      lead={
        <span className="goal-card__icon" aria-hidden="true">
          <ChoreIcon icon={goal.icon} size={28} strokeWidth={2.4} />
        </span>
      }
    >
      <h3 className="label label--spaced">Who’s chipping in?</h3>
      <KidToggles
        kids={kids}
        selected={selected}
        onChange={setSelected}
        layout="grid"
        isDisabled={(k) => k.balance <= 0}
        sub={(k) => <span className={valid && k.balance < pts ? "delta--neg" : undefined}>{fmtPts(k.balance)} pts</span>}
        label="Who’s chipping in"
      />

      <h3 className="label label--spaced">How much each?</h3>
      <div className="amount-chips" role="radiogroup" aria-label="Points each">
        {QUICK.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={!other && amount === n}
            className={"amount-chip" + (!other && amount === n ? " is-on" : "")}
            onClick={() => {
              setOther(false);
              setAmount(n);
            }}
          >
            {n}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={other} className={"amount-chip" + (other ? " is-on" : "")} onClick={() => setOther(true)}>
          Other
        </button>
      </div>
      {other && (
        <input
          className="input amount-other"
          inputMode="numeric"
          pattern="[0-9]*"
          autoFocus
          value={otherText}
          onChange={(e) => setOtherText(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="Points each, e.g. 15"
          aria-label="Custom points each"
        />
      )}

      <div className="redeem-box chip-box">
        {picked.map((k) => (
          <div key={k.id} className="redeem-box__row">
            <span className="chip-box__kid">
              <span className="dot" style={{ background: k.color }} />
              {k.name}
            </span>
            <span className={valid && k.balance < pts ? "delta--neg" : undefined}>
              {fmtPts(k.balance)} → <strong>{fmtPts(k.balance - (valid ? pts : 0))}</strong>
            </span>
          </div>
        ))}
        <div className="redeem-box__row redeem-box__total">
          <span>Team goal</span>
          <strong>
            {fmtPts(after)} / {fmtPts(goal.target)}
          </strong>
        </div>
        <GoalBar goal={{ saved: after, target: goal.target, byKid: previewByKid(goal, picked, valid ? pts : 0) }} kids={kids} />
      </div>

      <p className={"help" + (error || short.length ? " is-error" : "")} role={error ? "alert" : undefined}>
        {hint}
      </p>

      <div className="sheet__actions sheet__actions--redeem">
        <button type="button" className="btn btn--soft" onClick={onClose} data-autofocus>
          Cancel
        </button>
        <button type="button" className="btn btn--sun btn--lg" disabled={!canGo} onClick={go}>
          {contribute.isPending ? "Saving…" : label}
        </button>
      </div>
    </Sheet>
  );
}

/** byKid after the pending contribution, so the bar grows in the sheet as you pick. */
function previewByKid(goal: TeamGoal, picked: Kid[], pts: number) {
  const m = new Map(goal.byKid.map((c) => [c.kidId, c.points]));
  if (pts > 0) for (const k of picked) m.set(k.id, (m.get(k.id) ?? 0) + pts);
  return [...m].map(([kidId, points]) => ({ kidId, points })).sort((a, b) => b.points - a.points);
}
