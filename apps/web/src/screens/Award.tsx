import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import type { AwardItem, Chore } from "../../shared/contract";
import { errorMessage } from "../api/client";
import { undoEntries, useAppState, useAward } from "../api/state";
import { Avatar } from "../components/Avatar";
import { ChoreIcon, UiIcon } from "../components/Icon";
import { KidToggles } from "../components/KidToggles";
import { useToast } from "../components/Toast";
import { Stepper } from "../components/ui";
import { fmtPts, joinNames, signed } from "../lib/format";
import { kidVars } from "../lib/kid";

/** Worker limit: count 1–20 per item. */
const MAX_COUNT = 20;

export function AwardScreen() {
  const { kidId } = useParams();
  const navigate = useNavigate();
  const { data } = useAppState();
  const award = useAward();
  const toast = useToast();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [custom, setCustom] = useState(0);
  const [customReason, setCustomReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Arriving from a kid's card preselects that kid; /award alone starts with nobody picked.
  const [selected, setSelected] = useState<string[]>(() => (kidId ? [kidId] : []));

  const kids = data?.kids ?? [];
  const picked = kids.filter((k) => selected.includes(k.id));
  const kid = picked.length === 1 ? picked[0] : null;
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

  // Drop kids that were removed on another phone.
  useEffect(() => {
    if (!data) return;
    setSelected((cur) => {
      const next = cur.filter((id) => data.kids.some((k) => k.id === id));
      return next.length === cur.length ? cur : next;
    });
  }, [data]);

  if (!data) return null;
  if (kids.length === 0) return <Navigate to="/kids/new" replace />;
  const many = picked.length > 1;
  const everyone = many && picked.length === kids.length;
  const who = everyone && kids.length > 2 ? "Everyone" : joinNames(picked.map((k) => k.name));
  const each = many ? " each" : "";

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
    setCustomReason("");
    setError(null);
  };

  const submit = () => {
    const items: AwardItem[] = Object.entries(counts).map(([choreId, count]) => ({ choreId, count }));
    if (custom !== 0) items.push({ delta: custom, reason: customReason.trim() || (custom > 0 ? "Bonus" : "Adjustment") });
    if (!items.length || !picked.length) return;
    setError(null);
    const ids0 = picked.map((k) => k.id);
    const names = joinNames(picked.map((k) => k.name));
    const color = kid?.color;
    const perKid = each;
    award.mutate(
      ids0.length === 1 ? { kidId: ids0[0], items } : { kidIds: ids0, items },
      {
        onSuccess: (res) => {
          clear();
          const ids = res.entries.map((e) => e.id);
          // Net per kid (every kid gets the same items).
          const first = res.entries[0]?.kidId;
          const net1 = res.entries.filter((e) => e.kidId === first).reduce((s, e) => s + e.delta, 0);
          navigator.vibrate?.(30);
          toast({
            message: net1 >= 0 ? `${signed(net1)}${perKid} for ${names}!` : `${signed(net1)}${perKid} from ${names}`,
            color,
            action: { label: "Undo", run: () => undoEntries(ids) },
          });
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  const label =
    picked.length === 0
      ? "Pick who gets points"
      : itemCount === 0
        ? "Pick a chore"
        : many
          ? net > 0
            ? `Award ${signed(net)} each · ${who}`
            : net < 0
              ? `Deduct ${signed(net)} each · ${who}`
              : `Save for ${who} (±0)`
          : net > 0
            ? `Award ${signed(net)} to ${who}`
            : net < 0
              ? `Deduct ${signed(net)} from ${who}`
              : `Save for ${who} (±0)`;

  return (
    <main className={"screen award" + (many ? " award--many" : "")} style={kidVars(kid ? kid.color : "#FFC23C")}>
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => (history.length > 1 ? navigate(-1) : navigate("/"))} aria-label="Back">
          <UiIcon name="back" size={22} />
        </button>
        <h1 className="topbar__title">Award points</h1>
        <Link to={kid ? `/history?kid=${kid.id}` : "/history"} className="icon-btn" aria-label={kid ? `${kid.name}'s history` : "History"}>
          <UiIcon name="history" size={22} />
        </Link>
      </header>

      <KidToggles kids={kids} selected={selected} onChange={setSelected} label="Who gets points" />
      <p className="award__summary">
        {kid
          ? `${kid.name} has ${fmtPts(kid.balance)} pts · ${signed(kid.weekEarned)} this week`
          : many
            ? `${picked.length} kids · each gets the same points`
            : "Tap one kid, or a few, to hand out points."}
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
        <div className="custom-row__head">
          <div>
            <div className="custom-row__title">Custom</div>
            <div className="custom-row__sub">Bonus or fix-up, steps of 5</div>
          </div>
          <Stepper value={custom} onChange={setCustom} step={5} min={-1000} max={1000} label="custom points" format={signed} tone={custom > 0 ? "earn" : custom < 0 ? "deduct" : "neutral"} />
        </div>
        {custom !== 0 && (
          <input
            className="input custom-row__reason"
            value={customReason}
            onChange={(e) => setCustomReason(e.target.value)}
            maxLength={60}
            enterKeyHint="done"
            aria-label="What are the custom points for?"
            placeholder={custom > 0 ? "What's it for? e.g. Helped Grandma" : "What's it for? e.g. Left a mess"}
          />
        )}
      </div>

      {error && (
        <p className="help is-error" role="alert">
          {error}
        </p>
      )}

      <div className="award__cta">
        {many && itemCount > 0 && net !== 0 && (
          <p className="award__total" aria-live="polite">
            <span className="award__total-avs" aria-hidden="true">
              {picked.slice(0, 4).map((k) => (
                <Avatar key={k.id} avatar={k.avatar} color={k.color} size={24} />
              ))}
            </span>
            {signed(net)} × {picked.length} kids = <strong>{signed(net * picked.length)} total</strong>
          </p>
        )}
        <button
          type="button"
          className={"btn btn--kid btn--lg btn--block" + (net < 0 ? " btn--deduct" : "")}
          disabled={itemCount === 0 || picked.length === 0 || award.isPending}
          onClick={submit}
        >
          {award.isPending ? "Saving…" : label}
        </button>
      </div>
    </main>
  );
}
