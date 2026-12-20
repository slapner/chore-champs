import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import type { LedgerEntry } from "../../shared/contract";
import { api, errorMessage } from "../api/client";
import { undoEntries, useAppState } from "../api/state";
import { ChoreIcon, UiIcon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { dayKey, dayLabel, fmtTime, signed } from "../lib/format";
import { kidVars } from "../lib/kid";
import { ledgerTitle } from "../lib/ledger";

const PAGE = 50;

interface Page {
  entries: LedgerEntry[];
  /** Number of entries in this page that weren't already seen (cursor-tie safety). */
  fresh: number;
}

export function HistoryScreen() {
  const { data: state } = useAppState();
  const [params, setParams] = useSearchParams();
  const kidFilter = params.get("kid");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const toast = useToast();
  const tz = state?.family.timeZone;

  const q = useInfiniteQuery({
    queryKey: ["ledger", kidFilter ?? "all"],
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) => {
      const sp = new URLSearchParams({ limit: String(PAGE) });
      if (kidFilter) sp.set("kidId", kidFilter);
      // One award creates several entries with the same createdAt, so ask for <= the last
      // timestamp (before = last + 1) and de-duplicate below.
      if (pageParam != null) sp.set("before", String(pageParam));
      const r = await api<{ entries: LedgerEntry[] }>(`/ledger?${sp}`);
      return { entries: r.entries, fresh: r.entries.length } as Page;
    },
    getNextPageParam: (last: Page, all: Page[]) => {
      if (last.entries.length < PAGE) return undefined;
      const seen = new Set<string>();
      let added = 0;
      for (const p of all.slice(0, -1)) for (const e of p.entries) seen.add(e.id);
      for (const e of last.entries) if (!seen.has(e.id)) added++;
      if (added === 0) return undefined;
      return last.entries[last.entries.length - 1].createdAt + 1;
    },
  });

  if (!state) return null;
  const kidById = new Map(state.kids.map((k) => [k.id, k]));

  // Flatten + dedupe, newest first.
  const seen = new Set<string>();
  const entries: LedgerEntry[] = [];
  for (const p of q.data?.pages ?? [])
    for (const e of p.entries)
      if (!seen.has(e.id)) {
        seen.add(e.id);
        entries.push(e);
      }

  const groups: { key: string; label: string; net: number; rows: LedgerEntry[] }[] = [];
  for (const e of entries) {
    const k = dayKey(e.createdAt, tz);
    let g = groups[groups.length - 1];
    if (!g || g.key !== k) {
      g = { key: k, label: dayLabel(e.createdAt, tz), net: 0, rows: [] };
      groups.push(g);
    }
    g.rows.push(e);
    if (!e.undone) g.net += e.delta;
  }

  const setKid = (id: string | null) => {
    setOpenRow(null);
    setParams(id ? { kid: id } : {}, { replace: true });
  };

  const undo = async (e: LedgerEntry) => {
    setUndoing(e.id);
    try {
      await undoEntries([e.id]);
      setOpenRow(null);
      const who = kidById.get(e.kidId)?.name;
      toast({ message: e.kind === "goal" ? `Gave ${-e.delta} pts back${who ? ` to ${who}` : ""}` : `Undid “${e.reason}”`, tone: "info" });
    } catch (err) {
      toast({ message: errorMessage(err), tone: "error" });
    } finally {
      setUndoing(null);
    }
  };

  return (
    <div className="history">
      <header className="page-head page-head--baseline">
        <h1 className="h1">History</h1>
        <span className="sub">Tap a row for actions</span>
      </header>

      <div className="chip-row" role="radiogroup" aria-label="Filter by kid">
        <button type="button" role="radio" aria-checked={!kidFilter} className={"filter-chip" + (!kidFilter ? " is-on" : "")} onClick={() => setKid(null)}>
          All
        </button>
        {state.kids.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={kidFilter === k.id} className={"filter-chip" + (kidFilter === k.id ? " is-on" : "")} onClick={() => setKid(k.id)} style={kidVars(k.color)}>
            <span className="dot" style={{ background: k.color }} />
            {k.name}
          </button>
        ))}
      </div>

      {q.isPending ? (
        <div className="skeleton-list" aria-label="Loading history" role="status">
          <span />
          <span />
          <span />
        </div>
      ) : q.isError ? (
        <div className="muted-box" role="alert">
          {errorMessage(q.error)}{" "}
          <button type="button" className="link-strong" onClick={() => q.refetch()}>
            Retry
          </button>
        </div>
      ) : entries.length === 0 ? (
        <p className="muted-box">No points yet{kidFilter && kidById.get(kidFilter) ? ` for ${kidById.get(kidFilter)!.name}` : ""}. Award some from Home!</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="day-group" aria-label={g.label}>
            <div className="day-group__head">
              <h2 className="h3">{g.label}</h2>
              <span className="sub">{signed(g.net)} net</span>
            </div>
            <ul className="list-card list-card--bordered">
              {g.rows.map((e) => {
                const kid = kidById.get(e.kidId);
                const open = openRow === e.id && !e.undone;
                const title = ledgerTitle(e, state.teamGoal);
                const isGoal = e.kind === "goal";
                return (
                  <li key={e.id} className={"h-row" + (open ? " is-open" : "") + (e.undone ? " is-undone" : "")}>
                    <button
                      type="button"
                      className="h-row__main"
                      onClick={() => setOpenRow(open ? null : e.id)}
                      aria-expanded={e.undone ? undefined : open}
                      aria-label={`${title}, ${kid?.name ?? "kid"}, ${signed(e.delta)} points, ${fmtTime(e.createdAt, tz)}${e.undone ? ", undone" : ""}`}
                    >
                      {isGoal ? (
                        <span className="h-row__goal" style={kidVars(kid?.color ?? "#5A6B78")} aria-hidden="true">
                          <ChoreIcon icon={state.teamGoal && state.teamGoal.id === e.goalId ? state.teamGoal.icon : "star"} size={16} strokeWidth={2.6} />
                        </span>
                      ) : (
                        <span className="dot" style={{ background: kid?.color ?? "#5A6B78" }} />
                      )}
                      <span className="h-row__text">
                        <span className="h-row__title">{title}</span>
                        <span className="h-row__sub">
                          {kid?.name ?? "Removed kid"} · {fmtTime(e.createdAt, tz)}
                          {e.undone ? " · undone" : ""}
                        </span>
                      </span>
                      <span className={"delta " + (e.delta >= 0 ? "delta--pos" : "delta--neg")}>{signed(e.delta)}</span>
                    </button>
                    {!e.undone && (
                      <button type="button" className="h-row__undo" tabIndex={open ? 0 : -1} aria-hidden={!open} onClick={() => undo(e)} disabled={undoing === e.id}>
                        <UiIcon name="undo" size={20} />
                        {undoing === e.id ? "…" : "Undo"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {q.hasNextPage && (
        <button type="button" className="btn btn--soft btn--block load-more" onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>
          {q.isFetchingNextPage ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
