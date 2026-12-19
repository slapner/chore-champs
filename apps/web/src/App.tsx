import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { api, errorMessage, setNeedsSetupHandler, setUnauthorizedHandler } from "./api/client";
import { useLive } from "./api/live";
import { lockApp, SESSION_KEY, SETUP_KEY, showSetup } from "./api/session";
import { queryClient, useAppState } from "./api/state";
import { ToastProvider } from "./components/Toast";
import { ErrorPanel, Spinner, TabBar } from "./components/ui";
import { AwardScreen } from "./screens/Award";
import { ChoresScreen } from "./screens/Chores";
import { HistoryScreen } from "./screens/History";
import { HomeScreen } from "./screens/Home";
import { KidEditScreen, KidsScreen } from "./screens/Kids";
import { RewardsScreen } from "./screens/Rewards";
import { SettingsScreen } from "./screens/Settings";
import { SetupScreen } from "./screens/Setup";
import { UnlockScreen } from "./screens/Unlock";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <Boot />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

function Boot() {
  useEffect(() => {
    setUnauthorizedHandler(lockApp);
    setNeedsSetupHandler(showSetup);
    return () => {
      setUnauthorizedHandler(null);
      setNeedsSetupHandler(null);
    };
  }, []);

  const setup = useQuery({
    queryKey: SETUP_KEY,
    queryFn: () => api<{ needsSetup: boolean }>("/setup"),
    staleTime: Infinity,
  });
  const session = useQuery({
    queryKey: SESSION_KEY,
    queryFn: () => api<{ authed: boolean }>("/session"),
    enabled: setup.data?.needsSetup === false,
    staleTime: Infinity,
  });

  if (setup.isPending) return <Spinner />;
  if (setup.isError) return <ErrorPanel message={errorMessage(setup.error)} onRetry={() => setup.refetch()} />;
  if (setup.data.needsSetup) return <SetupScreen />;
  if (session.isPending) return <Spinner />;
  if (session.isError) return <ErrorPanel message={errorMessage(session.error)} onRetry={() => session.refetch()} />;
  if (!session.data.authed) return <UnlockScreen />;
  return <Shell />;
}

function Shell() {
  useLive(true);
  const state = useAppState();

  if (state.isPending) return <Spinner />;
  if (state.isError) return <ErrorPanel message={errorMessage(state.error)} onRetry={() => state.refetch()} />;

  return (
    <div className="shell">
      <Routes>
        <Route path="/" element={<WithTabs><HomeScreen /></WithTabs>} />
        <Route path="/chores" element={<WithTabs><ChoresScreen /></WithTabs>} />
        <Route path="/rewards" element={<WithTabs><RewardsScreen /></WithTabs>} />
        <Route path="/history" element={<WithTabs><HistoryScreen /></WithTabs>} />
        <Route path="/settings" element={<WithTabs><SettingsScreen /></WithTabs>} />
        <Route path="/award" element={<AwardScreen />} />
        <Route path="/award/:kidId" element={<AwardScreen />} />
        <Route path="/kids" element={<KidsScreen />} />
        <Route path="/kids/new" element={<KidEditScreen />} />
        <Route path="/kids/:kidId" element={<KidEditScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function WithTabs({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="screen screen--tabs">{children}</main>
      <TabBar />
    </>
  );
}
