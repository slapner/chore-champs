import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { UiIcon } from "./Icon";

interface ToastData {
  id: number;
  message: string;
  tone?: "success" | "error" | "info";
  color?: string;
  action?: { label: string; run: () => Promise<void> | void };
  ms?: number;
}

type ShowToast = (t: Omit<ToastData, "id">) => void;
const Ctx = createContext<ShowToast>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<ShowToast>((t) => {
    seq.current += 1;
    setBusy(false);
    setToast({ ...t, id: seq.current });
  }, []);

  useEffect(() => {
    clearTimeout(timer.current);
    if (!toast) return;
    timer.current = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), toast.ms ?? (toast.action ? 6000 : 3200));
    return () => clearTimeout(timer.current);
  }, [toast]);

  const runAction = async () => {
    if (!toast?.action || busy) return;
    const id = toast.id;
    setBusy(true);
    try {
      await toast.action.run();
      setToast((cur) => (cur?.id === id ? null : cur));
    } catch {
      setToast((cur) => (cur?.id === id ? { ...cur, message: "Couldn't undo. Try from History.", action: undefined, tone: "error", id: id } : cur));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && (
          <div key={toast.id} className={"toast toast--" + (toast.tone ?? "success")} style={toast.color ? ({ "--kid": toast.color } as CSSProperties) : undefined}>
            {toast.tone !== "error" && (
              <span className="toast__dot" aria-hidden="true">
                <UiIcon name="check" size={16} strokeWidth={3} />
              </span>
            )}
            <span className="toast__msg">{toast.message}</span>
            {toast.action && (
              <button type="button" className="toast__action" onClick={runAction} disabled={busy}>
                <UiIcon name="undo" size={18} />
                {busy ? "…" : toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
