import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import type { AwardItem, Chore, Kid } from "../../shared/contract";
import { errorMessage } from "../api/client";
import { undoEntries, useAppState, useAward } from "../api/state";
import { Avatar } from "../components/Avatar";
import { ChoreIcon, UiIcon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { Stepper } from "../components/ui";
import { fmtPts, signed } from "../lib/format";
import { kidVars } from "../lib/kid";

/** Worker limit: count 1–20 per item. */
const MAX_COUNT = 20;

export function KidPills({ kids, value, onChange, label = "Kid" }: { kids: Kid[]; value: string | null; onChange: (id: string) => void; label?: string }) {
  return (
    <div className="kid-pills" role="radiogroup" aria-label={label}>
      {kids.map((k) => (
        <button
          key={k.id}
          type="button"
          role="radio"
          aria-checked={value === k.id}
          className={"kid-pill" + (value === k.id ? " is-on" : "")}
          style={kidVars(k.color)}
          onClick={() => onChange(k.id)}
        >
          <Avatar avatar={k.avatar} color={k.color} size={36} />
          <span>{k.name}</span>
        </button>
      ))}
    </div>
  );
}

export function AwardScreen() {
  const { kidId } = useParams();
  const navigate = useNavigate();
  const { data } = useAppState();
  const award = useAward();
  const toast = useToast();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [custom, setCustom] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const kids = data?.kids ?? [];
  const kid = kids.find((k) => k.id === kidId) ?? null;
  const earn = useMemo(() => (data?.chores ?? []).filter((c) => c.active && c.kind === "earn"), [data]);
  const deduct = useMemo(() => (data?.chores ?? []).filter((c) => c.active && c.kind === "deduct"), [data]);
  const byId = useMemo(() => new Map((data?.chores ?? []).map((c) => [c.id, c])), [data]);

  // Drop selections for chores that were deactivated/deleted on another phone.
  useEffect(() => {
    setCounts((c) => {
      const next = Object.fromEntries(Object.entries(c).filter(([id]) => byId.get(id)?.active));
      return Object.keys(next).length === Object.keys(c).length ? c : next;
    });
  }, [byId]);

  if (!data) return null;
  if (!kidId || !kid) {
    if (kids.length === 0) return <Navigate to="/kids/new" replace />;
    return <Navigate to={`/award/${kids[0].id}`} replace />;
  }

  const net =
    Object.entries(counts).reduce((s, [id, n]) => {
      const c = byId.get(id);
      return c ? s + (c.kind === "earn" ? c.points : -c.points) * n : s;
    }, 0) + custom;
  const itemCount = Object.values(counts).reduce((a, b) => a + b, 0) + (custom !== 0 ? 1 : 0);

  const bump = (c: Chore, d: number) => setCounts((cur) => {
    const n = Math.min(MAX_COUNT, Math.max(0, (cur[c.id] ?? 0) + d));
    const next = { ...cur };
    if (n === 0) delete next[c.id];
    else next[c.id] = n;
    return next;
  });
  const clear = () => {
    setCounts({});
    setCustom(0);
    setError(null);
  };

  const submit = () => {
    const items: AwardItem[] = Object.entries(counts).map(([choreId, count]) => ({ choreId, count }));
    if (custom !== 0) items.push({ delta: custom, reason: custom > 0 ? "Bonus" : "Adjustment" });
    if (!items.length) return;
    setError(null);
    const name = kid.name;
    const color = kid.color;
    award.mutate(
      { kidId: kid.id, items },
      {
        onSuccess: (res) => {
          clear();
          const ids = res.entries.map((e) => e.id);
          const total = res.entries.reduce((s, e) => s + e.delta, 0);
          navigator.vibrate?.(30);
          toast({
            message: total >= 0 ? `${signed(total)} for ${name}!` : `${signed(total)} from ${name}`,
            color,
            action: { label: "Undo", run: () => undoEntries(ids) },
          });
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  const label =
    itemCount === 0
      ? "Pick a chore"
      : net > 0
        ? `Award ${signed(net)} to ${kid.name}`
        : net < 0
          ? `Deduct ${signed(net)} from ${kid.name}`
          : `Save for ${kid.name} (±0)`;

  return (
    <main className="screen award" style={kidVars(kid.color)}>
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => (history.length > 1 ? navigate(-1) : navigate("/"))} aria-label="Back">
          <UiIcon name="back" size={22} />
        </button>
        <h1 className="topbar__title">Award points</h1>
        <Link to={`/history?kid=${kid.id}`} className="icon-btn" aria-label={`${kid.name}'s history`}>
          <UiIcon name="history" size={22} />
        </Link>
      </header>

      <KidPills kids={kids} value={kid.id} onChange={(id) => navigate(`/award/${id}`, { replace: true })} />
      <p className="award__summary">
        {kid.name} has {fmtPts(kid.balance)} pts · {signed(kid.weekEarned)} this week
      </p>

      <div className="section-head section-head--tight">
        <h2 className="label">Chores</h2>
        {itemCount > 0 && (
          <button type="button" className="link-strong" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      {earn.length === 0 ? (
        <p className="muted-box">
          No active chores. <Link to="/chores">Add some</Link>
        </p>
      ) : (
        <div className="chore-grid">
          {earn.map((c) => {
            const n = counts[c.id] ?? 0;
            return (
              <div key={c.id} className={"chore-tile" + (n ? " is-on" : "")}>
                <button type="button" className="chore-tile__main" onClick={() => bump(c, 1)} aria-label={`${c.title}, ${signed(c.points)} points${n ? `, selected ${n} times` : ""}`}>
                  <span className="chore-tile__top">
                    <span className="icon-tile">
                      <ChoreIcon icon={c.icon} size={20} />
                    </span>
                    <span className="chore-tile__pts">{signed(c.points)}</span>
                  </span>
                  <span className="chore-tile__title">{c.title}</span>
                </button>
                {n > 0 && (
                  <button type="button" className="count-chip" onClick={() => bump(c, -1)} aria-label={`Remove one ${c.title}`}>
                    ×{n}
                    <UiIcon name="minus" size={12} strokeWidth={3} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {deduct.length > 0 && (
        <>
          <h2 className="label label--spaced">Deductions</h2>
          <div className="deduct-row">
            {deduct.map((c) => {
              const n = counts[c.id] ?? 0;
              return (
                <span key={c.id} className={"deduct-chip-wrap" + (n ? " is-on" : "")}>
                  <button type="button" className="deduct-chip" onClick={() => bump(c, 1)} aria-label={`${c.title}, minus ${c.points} points${n ? `, selected ${n} times` : ""}`}>
                    {c.title} <span className="delta--neg">{signed(-c.points)}</span>
                  </button>
                  {n > 0 && (
                    <button type="button" className="count-chip count-chip--deduct" onClick={() => bump(c, -1)} aria-label={`Remove one ${c.title}`}>
                      ×{n}
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        </>
      )}

      <div className="custom-row">
        <div>
          <div className="custom-row__title">Custom</div>
          <div className="custom-row__sub">Bonus or fix-up, steps of 5</div>
        </div>
        <Stepper value={custom} onChange={setCustom} step={5} min={-1000} max={1000} label="custom points" format={signed} tone={custom > 0 ? "earn" : custom < 0 ? "deduct" : "neutral"} />
      </div>

      {error && (
        <p className="help is-error" role="alert">
          {error}
        </p>
      )}

      <div className="award__cta">
        <button type="button" className={"btn btn--kid btn--lg btn--block" + (net < 0 ? " btn--deduct" : "")} disabled={itemCount === 0 || award.isPending} onClick={submit}>
          {award.isPending ? "Saving…" : label}
        </button>
      </div>
    </main>
  );
}
