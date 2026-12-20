import { Link, useNavigate } from "react-router";
import type { AppState } from "../../shared/contract";
import { api } from "../api/client";
import { lockApp } from "../api/session";
import { useAppState } from "../api/state";
import { Avatar } from "../components/Avatar";
import { ChoreIcon, UiIcon } from "../components/Icon";
import { TeamGoalSection } from "../components/TeamGoal";
import { kidVars } from "../lib/kid";
import { ledgerTitle } from "../lib/ledger";
import { fmtPts, ordinal, signed, todayHeading, whenShort } from "../lib/format";
import { Wordmark } from "./Unlock";

export function HomeScreen() {
  const { data } = useAppState();
  const navigate = useNavigate();
  if (!data) return null;
  const s: AppState = data;
  const tz = s.family.timeZone;
  const ranked = [...s.kids].sort((a, b) => b.balance - a.balance || a.sortOrder - b.sortOrder);
  const kidById = new Map(s.kids.map((k) => [k.id, k]));
  const recent = s.recent.slice(0, 12);
  const familyWeek = s.kids.reduce((n, k) => n + k.weekEarned, 0);

  const lock = async () => {
    try {
      await api("/logout", { method: "POST", noAuthRedirect: true });
    } finally {
      lockApp();
    }
  };

  return (
    <div className="home">
      <header className="home__head">
        <Wordmark size={24} />
        <span className="pill-muted" title="Family">
          {s.family.name}
        </span>
        <button type="button" className="icon-btn" onClick={lock} aria-label="Lock (log out)">
          <UiIcon name="lock" size={20} />
        </button>
      </header>

      <p className="eyebrow">{todayHeading(tz)}</p>
      <h1 className="h1">{s.kids.length ? "Who pitched in today?" : "Welcome, champs!"}</h1>

      {s.kids.length === 0 ? (
        <section className="empty-hero">
          <div className="trio" aria-hidden="true">
            <Avatar avatar="fox" color="#FF6B5B" size={72} backdrop="#FFE6E3" />
            <Avatar avatar="owl" color="#FFC23C" size={72} backdrop="#FFF3D6" />
            <Avatar avatar="whale" color="#3BB4EE" size={72} backdrop="#DFF2FC" />
          </div>
          <p>Add each kid with their own character and color. Then start handing out points!</p>
          <Link to="/kids/new" className="btn btn--ink btn--lg btn--block">
            <UiIcon name="plus" size={20} strokeWidth={3} />
            Add your first kid
          </Link>
        </section>
      ) : (
        <ul className="kid-cards" aria-label="Leaderboard">
          {ranked.map((k, i) => (
            <li key={k.id}>
              <div className="kid-card" style={kidVars(k.color)} onClick={() => navigate(`/award/${k.id}`)}>
                <span className="kid-card__av">
                  <Avatar avatar={k.avatar} color={k.color} size={72} />
                  {i < 3 && k.balance > 0 && <span className="rank-badge">{ordinal(i + 1)}</span>}
                </span>
                <span className="kid-card__body">
                  <span className="kid-card__name">{k.name}</span>
                  <span className="kid-card__pts">
                    {fmtPts(k.balance)} <small>pts</small>
                  </span>
                  <span className="kid-card__week">{signed(k.weekEarned)} this week</span>
                </span>
                <Link to={`/award/${k.id}`} className="btn btn--ink kid-card__btn" aria-label={`Award points to ${k.name}`} onClick={(e) => e.stopPropagation()}>
                  <UiIcon name="plus" size={18} strokeWidth={3} />
                  Award
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {s.kids.length > 1 && (
        <Link to="/award" className="btn btn--soft btn--block award-group-btn">
          <UiIcon name="users" size={20} />
          Award several kids at once
        </Link>
      )}

      <TeamGoalSection state={s} />

      {s.kids.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="h2">Recent activity</h2>
            <Link to="/history" className="link-strong">
              See all
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="muted-box">Nothing yet today. Tap a kid to award their first points.</p>
          ) : (
            <ul className="recent-strip" aria-label="Recent activity">
              {recent.map((e) => {
                const kid = kidById.get(e.kidId);
                return (
                  <li key={e.id} className={"recent-card" + (e.undone ? " is-undone" : "")}>
                    <span className="recent-card__meta">
                      <span className="dot" style={{ background: kid?.color ?? "#5A6B78" }} />
                      {kid?.name ?? "—"} · {whenShort(e.createdAt, tz)}
                    </span>
                    <span className="recent-card__row">
                      <span className="recent-card__reason">
                        {e.kind === "goal" && <ChoreIcon icon={s.teamGoal && s.teamGoal.id === e.goalId ? s.teamGoal.icon : "star"} size={15} strokeWidth={2.6} className="recent-card__goal" />}
                        {ledgerTitle(e, s.teamGoal)}
                      </span>
                      <span className={"delta " + (e.delta >= 0 ? "delta--pos" : "delta--neg")}>{signed(e.delta)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <section className="family-week" aria-label="Family week">
            <span className="family-week__star" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30">
                <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="#FFC23C" stroke="#14212B" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </span>
            <div className="family-week__body">
              <div className="family-week__title">Family week: {signed(familyWeek)} pts</div>
              <div className="family-week__bar" role="img" aria-label={ranked.map((k) => `${k.name} ${k.weekEarned}`).join(", ")}>
                {familyWeek > 0 ? (
                  s.kids.filter((k) => k.weekEarned > 0).map((k) => <span key={k.id} style={{ flexGrow: k.weekEarned, background: k.color }} />)
                ) : (
                  <span style={{ flexGrow: 1, background: "#E3EAEE" }} />
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
