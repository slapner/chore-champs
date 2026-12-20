import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import type { AppState, AwardReq, AwardRes, ContributeReq, Device } from "../../shared/contract";
import { api, ApiFailure, type ApiOptions } from "./client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) => !(err instanceof ApiFailure && err.status >= 400 && err.status < 500) && count < 2,
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false },
  },
});

export const STATE_KEY = ["state"] as const;

/**
 * Single entry point for every AppState snapshot (HTTP responses and socket pushes race):
 * drop a snapshot that is older than what we already have.
 */
export function applyState(next: AppState) {
  queryClient.setQueryData<AppState>(STATE_KEY, (old) => (old && old.serverTime > next.serverTime ? old : next));
}

/** Call after anything that changes the ledger (award, redeem, undo, live push). */
export function invalidateLedger() {
  void queryClient.invalidateQueries({ queryKey: ["ledger"] });
}

export function useAppState() {
  return useQuery({
    queryKey: STATE_KEY,
    queryFn: () => api<AppState>("/state"),
  });
}

/** Mutations whose response is a full AppState. */
export function useStateMutation<V>(fn: (vars: V) => { path: string } & ApiOptions) {
  return useMutation({
    mutationFn: (vars: V) => {
      const { path, ...opts } = fn(vars);
      return api<AppState>(path, opts);
    },
    onSuccess: (state) => applyState(state),
  });
}

export function useAward() {
  return useMutation({
    mutationFn: (req: AwardReq) => api<AwardRes>("/award", { method: "POST", body: req }),
    onSuccess: (res) => {
      applyState(res.state);
      invalidateLedger();
    },
  });
}

export function useRedeem() {
  return useMutation({
    mutationFn: (req: { kidId: string; rewardId: string }) => api<AwardRes>("/redeem", { method: "POST", body: req }),
    onSuccess: (res) => {
      applyState(res.state);
      invalidateLedger();
    },
  });
}

/** Move points from one or more kids into the open team goal. */
export function useContribute(goalId: string) {
  return useMutation({
    mutationFn: (req: ContributeReq) => api<AwardRes>(`/goal/${encodeURIComponent(goalId)}/contribute`, { method: "POST", body: req }),
    onSuccess: (res) => {
      applyState(res.state);
      invalidateLedger();
    },
  });
}

/** Undo entries one after another (sequential so snapshots arrive in order). */
export async function undoEntries(ids: string[]) {
  let last: AppState | null = null;
  for (const id of ids) last = await api<AppState>(`/ledger/${encodeURIComponent(id)}/undo`, { method: "POST" });
  if (last) applyState(last);
  invalidateLedger();
}

export function useDevices() {
  return useQuery({
    queryKey: ["devices"],
    queryFn: () => api<{ devices: Device[] }>("/devices").then((r) => r.devices),
    refetchInterval: 60_000,
  });
}
