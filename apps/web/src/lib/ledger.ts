import type { LedgerEntry, TeamGoal } from "../../shared/contract";

/** Display title for a ledger row. Goal rows read "Team goal: …" whatever the stored reason looks like. */
export function ledgerTitle(e: LedgerEntry, goal?: TeamGoal | null): string {
  if (e.kind !== "goal") return e.reason;
  const r = e.reason.trim();
  if (/^team goal\b/i.test(r)) return r;
  const name = r || (goal && goal.id === e.goalId ? goal.title : "");
  return name ? `Team goal: ${name}` : "Team goal";
}
