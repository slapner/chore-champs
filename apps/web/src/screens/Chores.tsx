import { useState, type FormEvent } from "react";
import type { Chore, Icon } from "../../shared/contract";
import { errorMessage } from "../api/client";
import { useAppState, useStateMutation } from "../api/state";
import { ChoreIcon, UiIcon } from "../components/Icon";
import { CHORE_ICON_ORDER, IconPicker, useIconAuto } from "../components/IconPicker";
import { useToast } from "../components/Toast";
import { ConfirmSheet, Segmented, Sheet, Stepper, Toggle, useSheetParam } from "../components/ui";
import { signed } from "../lib/format";

type ChoreDraft = Pick<Chore, "title" | "points" | "kind" | "icon">;

export function ChoresScreen() {
  const { data } = useAppState();
  const sheet = useSheetParam("edit");
  const toast = useToast();
  const patch = useStateMutation(({ id, ...b }: { id: string } & Partial<Chore>) => ({ path: `/chores/${id}`, method: "PATCH", body: b }));

  if (!data) return null;
  const earn = data.chores.filter((c) => c.kind === "earn");
  const deduct = data.chores.filter((c) => c.kind === "deduct");
  const editing = sheet.value === "new" ? null : (data.chores.find((c) => c.id === sheet.value) ?? null);
  const sheetOpen = sheet.value === "new" || editing !== null;

  const toggle = (c: Chore, active: boolean) =>
    patch.mutate({ id: c.id, active }, { onError: (e) => toast({ message: errorMessage(e), tone: "error" }) });

  const list = (rows: Chore[]) => (
    <ul className="list-card">
      {rows.map((c) => (
        <li key={c.id} className={"list-row" + (c.active ? "" : " is-off")}>
          <button type="button" className="list-row__main" onClick={() => sheet.open(c.id)} aria-label={`Edit ${c.title}`}>
            <span className="icon-tile icon-tile--white">
              <ChoreIcon icon={c.icon} size={22} />
            </span>
            <span className="list-row__text">
              <span className="list-row__title">{c.title}</span>
              <span className="list-row__sub">
                {signed(c.kind === "earn" ? c.points : -c.points)} pts{c.active ? "" : " · hidden"}
              </span>
            </span>
          </button>
          <Toggle on={c.active} onChange={(v) => toggle(c, v)} label={`${c.title} active`} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="editor">
      <header className="page-head">
        <div>
          <h1 className="h1">Chores</h1>
          <p className="sub">
            {earn.length} earn · {deduct.length} deduct
          </p>
        </div>
        <button type="button" className="btn btn--ink" onClick={() => sheet.open("new")}>
          <UiIcon name="plus" size={18} strokeWidth={3} />
          Add chore
        </button>
      </header>

      <h2 className="label label--spaced">Earn points</h2>
      {earn.length ? list(earn) : <p className="muted-box">No chores yet. Add one to start awarding points.</p>}

      <h2 className="label label--spaced">Deductions</h2>
      {deduct.length ? list(deduct) : <p className="muted-box">No deductions. That’s a happy house.</p>}

      <p className="help help--center">Turned-off chores are hidden from the award screen but keep their history.</p>

      <ChoreSheet key={sheet.value ?? "closed"} open={sheetOpen} chore={editing} onClose={sheet.close} />
    </div>
  );
}

function ChoreSheet({ open, chore, onClose }: { open: boolean; chore: Chore | null; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<ChoreDraft>(() => (chore ? { title: chore.title, points: chore.points, kind: chore.kind, icon: chore.icon } : { title: "", points: 10, kind: "earn", icon: "broom" }));
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const auto = useIconAuto(chore !== null);
  const save = useStateMutation((d: ChoreDraft) => (chore ? { path: `/chores/${chore.id}`, method: "PATCH", body: d } : { path: "/chores", method: "POST", body: d }));
  const del = useStateMutation(() => ({ path: `/chores/${chore!.id}`, method: "DELETE" }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) return setError("Give the chore a name.");
    save.mutate(
      { ...draft, title },
      {
        onSuccess: () => {
          toast({ message: chore ? "Chore saved" : `Added “${title}”` });
          onClose();
        },
        onError: (er) => setError(errorMessage(er)),
      },
    );
  };

  return (
    <>
      <Sheet open={open && !confirm} title={chore ? "Edit chore" : "New chore"} onClose={onClose}>
        <form onSubmit={submit} className="sheet__form">
          <label className="field">
            <span className="field__label">Title</span>
            <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value, icon: auto.iconFor(e.target.value, draft.icon) })} maxLength={40} placeholder="Water the plants" />
          </label>
          <div className="field">
            <span className="field__label">Icon</span>
            <IconPicker
              value={draft.icon}
              text={draft.title}
              fallback={CHORE_ICON_ORDER}
              auto={!auto.manual}
              onPick={(icon: Icon) => {
                auto.setManual(true);
                setDraft({ ...draft, icon });
              }}
              onAuto={(top) => {
                auto.setManual(false);
                if (top) setDraft({ ...draft, icon: top });
              }}
            />
          </div>
          <div className="grid-2">
            <div className="field">
              <span className="field__label">Points</span>
              <Stepper
                value={draft.points}
                onChange={(points) => setDraft({ ...draft, points })}
                min={5}
                max={1000}
                step={5}
                label="points"
                format={(v) => signed(draft.kind === "earn" ? v : -v)}
                tone={draft.kind}
              />
            </div>
            <div className="field">
              <span className="field__label">Type</span>
              <Segmented
                label="Type"
                value={draft.kind}
                onChange={(kind) => setDraft({ ...draft, kind })}
                options={[
                  { value: "earn", label: "Earn" },
                  { value: "deduct", label: "Deduct" },
                ]}
              />
            </div>
          </div>
          {error && (
            <p className="help is-error" role="alert">
              {error}
            </p>
          )}
          <div className="sheet__actions">
            {chore ? (
              <button type="button" className="btn btn--outline-danger" onClick={() => setConfirm(true)}>
                Delete
              </button>
            ) : (
              <button type="button" className="btn btn--soft" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn--ink" disabled={save.isPending}>
              {save.isPending ? "Saving…" : chore ? "Save chore" : "Add chore"}
            </button>
          </div>
        </form>
      </Sheet>
      {chore && (
        <ConfirmSheet
          open={open && confirm}
          title={`Delete “${chore.title}”?`}
          body={<p>It disappears from the award screen. Points already earned stay. Tip: switch it off instead to hide it for now.</p>}
          confirmLabel="Delete chore"
          busy={del.isPending}
          onClose={() => setConfirm(false)}
          onConfirm={() =>
            del.mutate(undefined, {
              onSuccess: () => {
                toast({ message: "Chore deleted" });
                onClose();
              },
              onError: (er) => {
                setConfirm(false);
                setError(errorMessage(er));
              },
            })
          }
        />
      )}
    </>
  );
}
