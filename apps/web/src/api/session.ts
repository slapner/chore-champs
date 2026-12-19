import { queryClient } from "./state";

export const SETUP_KEY = ["setup"] as const;
export const SESSION_KEY = ["session"] as const;

/** Lock the app: forget the session and every cached piece of family data. */
export function lockApp() {
  queryClient.setQueryData(SESSION_KEY, { authed: false });
  queryClient.removeQueries({ queryKey: ["state"] });
  queryClient.removeQueries({ queryKey: ["ledger"] });
  queryClient.removeQueries({ queryKey: ["devices"] });
}

/** The family was reset / never set up: show the Setup screen. */
export function showSetup() {
  queryClient.setQueryData(SETUP_KEY, { needsSetup: true });
  queryClient.removeQueries({ queryKey: ["state"] });
}

export function markUnlocked() {
  queryClient.setQueryData(SETUP_KEY, { needsSetup: false });
  queryClient.setQueryData(SESSION_KEY, { authed: true });
}
