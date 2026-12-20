import { useState, type FormEvent } from "react";
import type { Icon, Kid, Reward } from "../../shared/contract";
import { ApiFailure, errorMessage } from "../api/client";
import { useAppState, useRedeem, useStateMutation } from "../api/state";
import { Avatar } from "../components/Avatar";
import { ChoreIcon, UiIcon } from "../components/Icon";
import { IconPicker, REWARD_ICON_ORDER, useIconAuto } from "../components/IconPicker";
import { TeamGoalSection } from "../components/TeamGoal";
import { useToast } from "../components/Toast";
import { ConfirmSheet, gradedPoints, Segmented, Sheet, Stepper, Toggle, useSheetParam } from "../components/ui";
import { fmtPts, possessive, signed } from "../lib/format";
import { kidVars } from "../lib/kid";

type RewardDraft = Pick<Reward, "title" | "cost" | "icon"> & { active: boolean };

type RewardSort = "low" | "high" | "name" | "custom";
const SORT_OPTIONS: { value: RewardSort; label: string }[] = [
  { value: "low", label: "Lowest" },
  { value: "high", label: "Highest" },
  { value: "name", label: "A–Z" },
  { value: "custom", label: "Added" },
];
const SORT_KEY = "cc.rewardSort";

/** Sort choice, remembered on this phone. Default: points lowest to highest. */
function useRewardSort(): [RewardSort, (s: RewardSort) => void] {
  const [sort, setSort] = useState<RewardSort>(() => {
    try {
      const v = localStorage.getItem(SORT_KEY);
      return SORT_OPTIONS.some((o) => o.value === v) ? (v as RewardSort) : "low";
    } catch {
      return "low";
    }
  });
  const set = (s: RewardSort) => {
    setSort(s);
    try {
      localStorage.setItem(SORT_KEY, s);
    } catch {
      /* private mode */
    }
  };
  return [sort, set];
}

function compareRewards(sort: RewardSort) {
  return (a: Reward, b: Reward) =>
    Number(b.active) - Number(a.active) || // hidden rewards always last
    (sort === "low" ? a.cost - b.cost : sort === "high" ? b.cost - a.cost : sort === "name" ? a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) : 0) ||
    a.sortOrder - b.sortOrder;
}

export function RewardsScreen() {
  const { data } = useAppState();
  const edit = useSheetParam("edit");
  const redeem = useSheetParam("redeem");
  const [sort, setSort] = useRewardSort();

  if (!data) return null;
  const rewards = [...data.rewards].sort(compareRewards(sort));
  const editing = edit.value === "new" ? null : (data.rewards.find((r) => r.id === edit.value) ?? null);
  const editOpen = edit.value === "new" || editing !== null;
  const redeemReward = data.rewards.find((r) => r.id === redeem.value) ?? null;
  const redeemKid = data.kids.find((k) => k.id === redeem.params.get("kid")) ?? null;

  return (
    <div className="editor">
      <header className="page-head">
        <div>
          <h1 className="h1">Rewards</h1>
          <p className="sub">What points can buy</p>
        </div>
        <button type="button" className="btn btn--ink" onClick={() => edit.open("new")}>
          <UiIcon name="plus" size={18} strokeWidth={3} />
          Add reward
        </button>
      </header>

      <TeamGoalSection state={data} />
      {data.kids.length > 0 && <h2 className="h2 rewards__solo">Rewards for each kid</h2>}

      {rewards.length > 1 && (
        <div className="rewards__sort">
          <span className="rewards__sort-label">Sort</span>
          <Segmented value={sort} options={SORT_OPTIONS} onChange={setSort} label="Sort rewards" />
        </div>
      )}

      {rewards.length === 0 && <p className="muted-box">No rewards yet. Add something worth saving up for.</p>}

      <ul className="reward-list">
        {rewards.map((r) => (
          <li key={r.id} className={"reward-card" + (r.active ? "" : " is-off")}>
            <div className="reward-card__head">
              <span className="icon-tile icon-tile--white">
                <ChoreIcon icon={r.icon} size={22} />
              </span>
              <span className="reward-card__title">
                {r.title}
                {!r.active && <span className="tag">Hidden</span>}
              </span>
              <span className="reward-card__cost">{fmtPts(r.cost)} pts</span>
              <button type="button" className="icon-btn icon-btn--sm" onClick={() => edit.open(r.id)} aria-label={`Edit ${r.title}`}>
                <UiIcon name="edit" size={18} />
              </button>
            </div>
            {data.kids.length > 0 && r.active && (
              <div className="progress-grid" style={{ gridTemplateColumns: `repeat(${Math.min(3, data.kids.length)}, minmax(0, 1fr))` }}>
                {data.kids.map((k) => (
                  <KidProgress key={k.id} kid={k} reward={r} onRedeem={() => redeem.open(r.id, { kid: k.id })} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {data.kids.length > 0 && <p className="help help--center">Tap a kid’s bar to redeem a reward for them.</p>}

      <RewardSheet key={edit.value ?? "closed"} open={editOpen} reward={editing} onClose={edit.close} />
      {redeemReward && redeemKid && <RedeemSheet key={redeemReward.id + redeemKid.id} kid={redeemKid} reward={redeemReward} onClose={redeem.close} />}
    </div>
  );
}

function KidProgress({ kid, reward, onRedeem }: { kid: Kid; reward: Reward; onRedeem: () => void }) {
  const pct = Math.max(0, Math.min(100, (kid.balance / reward.cost) * 100));
  const ready = kid.balance >= reward.cost;
  return (
    <button type="button" className="kid-progress" style={kidVars(kid.color)} onClick={onRedeem} aria-label={`Redeem ${reward.title} for ${kid.name}: ${ready ? "ready" : `${reward.cost - kid.balance} points to go`}`}>
      <span className="kid-progress__top">
        <span className="kid-progress__name">{kid.name}</span>
        <span className={ready ? "kid-progress__ready" : "kid-progress__togo"}>{ready ? "Ready" : `${fmtPts(reward.cost - kid.balance)} to go`}</span>
      </span>
      <span className="bar">
        <span className="bar__fill" style={{ width: `${pct}%` }} />
      </span>
    </button>
  );
}

function RedeemSheet({ kid, reward, onClose }: { kid: Kid; reward: Reward; onClose: () => void }) {
  const redeem = useRedeem();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const left = kid.balance - reward.cost;
  const enough = left >= 0;

  const go = () =>
    redeem.mutate(
      { kidId: kid.id, rewardId: reward.id },
      {
        onSuccess: () => {
          toast({ message: `${kid.name} redeemed ${reward.title}!`, color: kid.color });
          onClose();
        },
        onError: (e) => setError(e instanceof ApiFailure && e.code === "insufficient_points" ? `${kid.name} doesn’t have enough points yet.` : errorMessage(e)),
      },
    );

  return (
    <Sheet open title={`Redeem for ${kid.name}`} subtitle={reward.title} onClose={onClose} hideClose lead={<Avatar avatar={kid.avatar} color={kid.color} size={64} backdrop="#FFFFFF" ring />}>
      <div className="redeem-box" style={kidVars(kid.color)}>
        <div className="redeem-box__row">
          <span>{possessive(kid.name)} balance</span>
          <strong>{fmtPts(kid.balance)}</strong>
        </div>
        <div className="redeem-box__row">
          <span>{reward.title}</span>
          <strong className="delta--neg">{signed(-reward.cost)}</strong>
        </div>
        <div className="redeem-box__row redeem-box__total">
          <span>Left after</span>
          <strong className={enough ? "" : "delta--neg"}>{fmtPts(left)} pts</strong>
        </div>
      </div>
      <p className={"help" + (enough ? "" : " is-error")} role={error ? "alert" : undefined}>
        {error ?? (enough ? `The TV will throw ${kid.name} a little celebration.` : `${kid.name} needs ${fmtPts(-left)} more points.`)}
      </p>
      <div className="sheet__actions sheet__actions--redeem">
        <button type="button" className="btn btn--soft" onClick={onClose} data-autofocus>
          Cancel
        </button>
        <button type="button" className="btn btn--kid btn--lg" style={kidVars(kid.color)} disabled={!enough || redeem.isPending} onClick={go}>
          {redeem.isPending ? "Redeeming…" : `Redeem ${signed(-reward.cost)}`}
        </button>
      </div>
    </Sheet>
  );
}

function RewardSheet({ open, reward, onClose }: { open: boolean; reward: Reward | null; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<RewardDraft>(() =>
    reward ? { title: reward.title, cost: reward.cost, icon: reward.icon, active: reward.active } : { title: "", cost: 300, icon: "gift", active: true },
  );
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const auto = useIconAuto(reward !== null);
  const save = useStateMutation((d: RewardDraft) => {
    if (reward) return { path: `/rewards/${reward.id}`, method: "PATCH", body: d };
    const { active: _a, ...create } = d;
    void _a;
    return { path: "/rewards", method: "POST", body: create };
  });
  const del = useStateMutation(() => ({ path: `/rewards/${reward!.id}`, method: "DELETE" }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) return setError("Give the reward a name.");
    save.mutate(
      { ...draft, title },
      {
        onSuccess: () => {
          toast({ message: reward ? "Reward saved" : `Added “${title}”` });
          onClose();
        },
        onError: (er) => setError(errorMessage(er)),
      },
    );
  };

  return (
    <>
      <Sheet open={open && !confirm} title={reward ? "Edit reward" : "New reward"} onClose={onClose}>
        <form onSubmit={submit} className="sheet__form">
          <label className="field">
            <span className="field__label">Title</span>
            <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value, icon: auto.iconFor(e.target.value, draft.icon) })} maxLength={40} placeholder="Pizza night" />
          </label>
          <div className="field">
            <span className="field__label">Icon</span>
            <IconPicker
              value={draft.icon}
              text={draft.title}
              fallback={REWARD_ICON_ORDER}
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
          <div className="grid-2">
            <div className="field">
              <span className="field__label">Cost</span>
              <Stepper value={draft.cost} onChange={(cost) => setDraft({ ...draft, cost })} min={5} max={100000} next={gradedPoints} label="cost" format={(v) => fmtPts(v)} />
            </div>
            {reward && (
              <div className="field">
                <span className="field__label">Show on TV</span>
                <div className="toggle-field">
                  <span>{draft.active ? "Visible" : "Hidden"}</span>
                  <Toggle on={draft.active} onChange={(active) => setDraft({ ...draft, active })} label="Reward visible" />
                </div>
              </div>
            )}
          </div>
          {error && (
            <p className="help is-error" role="alert">
              {error}
            </p>
          )}
          <div className="sheet__actions">
            {reward ? (
              <button type="button" className="btn btn--outline-danger" onClick={() => setConfirm(true)}>
                Delete
              </button>
            ) : (
              <button type="button" className="btn btn--soft" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn--ink" disabled={save.isPending}>
              {save.isPending ? "Saving…" : reward ? "Save reward" : "Add reward"}
            </button>
          </div>
        </form>
      </Sheet>
      {reward && (
        <ConfirmSheet
          open={open && confirm}
          title={`Delete “${reward.title}”?`}
          body={<p>Past redemptions stay in History.</p>}
          confirmLabel="Delete reward"
          busy={del.isPending}
          onClose={() => setConfirm(false)}
          onConfirm={() =>
            del.mutate(undefined, {
              onSuccess: () => {
                toast({ message: "Reward deleted" });
                onClose();
              },
              onError: (er) => {
                setConfirm(false);
                setError(errorMessage(er));
              },
            })
          }
        />
      )}
    </>
  );
}
