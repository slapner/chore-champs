import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import { UiIcon, type UiIconName } from "./Icon";

/* ------------------------------------------------------------------ Sheet */

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Optional element shown left of the title (e.g. avatar). */
  lead?: ReactNode;
  subtitle?: string;
  hideClose?: boolean;
}

/** Bottom sheet dialog with backdrop, Esc to close and a simple focus trap. */
export function Sheet({ open, title, onClose, children, lead, subtitle, hideClose }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>("input, textarea, select, [data-autofocus]") ?? el;
    first?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === "Tab" && el) {
        const f = el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const a = f[0];
        const b = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          b.focus();
        } else if (!e.shiftKey && document.activeElement === b) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("no-scroll");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("no-scroll");
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="sheet-layer">
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} tabIndex={-1}>
        <div className="sheet__grab" aria-hidden="true" />
        <div className="sheet__head">
          {lead}
          <div className="sheet__titles">
            <h2 id={titleId} className="sheet__title">
              {title}
            </h2>
            {subtitle && <p className="sheet__subtitle">{subtitle}</p>}
          </div>
          {!hideClose && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <UiIcon name="close" size={20} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * URL-addressable sheet state (e.g. `?edit=abc`) so Android back closes the sheet.
 * Opening pushes a history entry; closing pops it (or replaces when deep-linked).
 */
export function useSheetParam(name: string) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const value = params.get(name);
  const open = (v: string, extra?: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.set(name, v);
    if (extra) for (const [k, x] of Object.entries(extra)) next.set(k, x);
    setParams(next, { state: { sheet: true } });
  };
  const close = () => {
    if ((location.state as { sheet?: boolean } | null)?.sheet) navigate(-1);
    else setParams(new URLSearchParams(), { replace: true });
  };
  return { value, params, open, close };
}

/* ----------------------------------------------------------------- Toggle */

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={"switch" + (on ? " switch--on" : "")}
      onClick={() => onChange(!on)}
      disabled={disabled}
    >
      <span className="switch__track">
        <span className="switch__knob" />
      </span>
    </button>
  );
}

/* ---------------------------------------------------------------- Stepper */

/**
 * Graded points step for costs/targets: 5 below 50, 10 up to 199, 50 up to 999, 100 from 1000.
 * Snaps to the step grid, so 47 − → 45, 50 − → 45, 200 − → 190, 1000 − → 950, 5 + → 10.
 */
export function gradedPoints(v: number, dir: 1 | -1): number {
  const size = (x: number) => (x < 50 ? 5 : x < 200 ? 10 : x < 1000 ? 50 : 100);
  if (dir > 0) {
    const s = size(v);
    return Math.floor(v / s) * s + s;
  }
  const s = size(v - 1);
  return Math.ceil(v / s) * s - s;
}

export function Stepper({
  value,
  onChange,
  step = 5,
  next,
  min = -Infinity,
  max = Infinity,
  label,
  format = (v: number) => String(v),
  tone,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  /** Custom stepping (e.g. gradedPoints); overrides `step`. */
  next?: (v: number, dir: 1 | -1) => number;
  min?: number;
  max?: number;
  label: string;
  format?: (v: number) => string;
  tone?: "earn" | "deduct" | "neutral";
}) {
  const down = next ? next(value, -1) : value - step;
  const up = next ? next(value, 1) : value + step;
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="stepper__btn" aria-label={`Decrease ${label}`} disabled={down < min} onClick={() => onChange(Math.max(min, down))}>
        <UiIcon name="minus" size={20} strokeWidth={3} />
      </button>
      <output className={"stepper__val" + (tone ? " tone-" + tone : "")} aria-live="polite">
        {format(value)}
      </output>
      <button type="button" className="stepper__btn" aria-label={`Increase ${label}`} disabled={up > max} onClick={() => onChange(Math.min(max, up))}>
        <UiIcon name="plus" size={20} strokeWidth={3} />
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- Segmented */

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={"segmented__opt" + (value === o.value ? " is-on" : "")} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Top bar */

export function TopBar({ title, back, right }: { title: string; back?: () => void; right?: ReactNode }) {
  return (
    <header className="topbar">
      {back ? (
        <button type="button" className="icon-btn" onClick={back} aria-label="Back">
          <UiIcon name="back" size={22} />
        </button>
      ) : (
        <span className="icon-btn-spacer" />
      )}
      <h1 className="topbar__title">{title}</h1>
      {right ?? <span className="icon-btn-spacer" />}
    </header>
  );
}

/* ---------------------------------------------------------------- Tab bar */

const TABS: { to: string; label: string; icon: UiIconName }[] = [
  { to: "/", label: "Home", icon: "home" },
  { to: "/chores", label: "Chores", icon: "chores" },
  { to: "/rewards", label: "Rewards", icon: "rewards" },
  { to: "/history", label: "History", icon: "history" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.to === "/"} className={({ isActive }) => "tab" + (isActive ? " is-active" : "")}>
          <span className="tab__pill">
            <UiIcon name={t.icon} size={22} />
          </span>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

/* ---------------------------------------------------------------- Misc */

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="center-fill" role="status" aria-label={label}>
      <span className="spinner" />
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="center-fill error-panel" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn--ink" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Two-button confirm sheet. */
export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
  danger = true,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  danger?: boolean;
}) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <div className="sheet__body">{body}</div>
      <div className="sheet__actions">
        <button type="button" className="btn btn--soft" onClick={onClose} data-autofocus>
          Cancel
        </button>
        <button type="button" className={"btn " + (danger ? "btn--danger" : "btn--ink")} onClick={onConfirm} disabled={busy}>
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
