import type { ReactNode } from "react";
import type { Kid } from "../../shared/contract";
import { kidVars } from "../lib/kid";
import { Avatar } from "./Avatar";
import { UiIcon } from "./Icon";

/**
 * Multi-select kid picker: tap avatars to toggle, optional "Everyone" shortcut.
 * `row` = horizontal scrolling pills (Award), `grid` = tiles with a sub line (Chip in).
 */
export function KidToggles({
  kids,
  selected,
  onChange,
  everyone = true,
  layout = "row",
  sub,
  isDisabled,
  label = "Kids",
}: {
  kids: Kid[];
  selected: string[];
  onChange: (ids: string[]) => void;
  everyone?: boolean;
  layout?: "row" | "grid";
  sub?: (k: Kid) => ReactNode;
  isDisabled?: (k: Kid) => boolean;
  label?: string;
}) {
  const pickable = kids.filter((k) => !isDisabled?.(k));
  const allOn = pickable.length > 0 && pickable.every((k) => selected.includes(k.id));
  // Keep request order = display order.
  const toggle = (id: string) => {
    const on = selected.includes(id);
    const next = new Set(on ? selected.filter((x) => x !== id) : [...selected, id]);
    onChange(kids.filter((k) => next.has(k.id)).map((k) => k.id));
  };

  return (
    <div className={layout === "grid" ? "kid-toggles kid-toggles--grid" : "kid-pills"} role="group" aria-label={label}>
      {everyone && kids.length > 1 && (
        <button
          type="button"
          aria-pressed={allOn}
          className={"kid-pill kid-pill--everyone" + (allOn ? " is-on" : "")}
          disabled={pickable.length === 0}
          onClick={() => onChange(allOn ? [] : pickable.map((k) => k.id))}
        >
          <span className="kid-pill__stack" aria-hidden="true">
            {kids.slice(0, 3).map((k) => (
              <Avatar key={k.id} avatar={k.avatar} color={k.color} size={26} />
            ))}
          </span>
          <span className="kid-pill__text">
            <span className="kid-pill__name">Everyone</span>
            {layout === "grid" && <span className="kid-pill__sub">{pickable.length} kids</span>}
          </span>
        </button>
      )}
      {kids.map((k) => {
        const on = selected.includes(k.id);
        const off = isDisabled?.(k) ?? false;
        return (
          <button
            key={k.id}
            type="button"
            aria-pressed={on}
            className={"kid-pill" + (on ? " is-on" : "")}
            style={kidVars(k.color)}
            disabled={off}
            onClick={() => toggle(k.id)}
          >
            <span className="kid-pill__av">
              <Avatar avatar={k.avatar} color={k.color} size={36} />
              {on && (
                <span className="kid-pill__check" aria-hidden="true">
                  <UiIcon name="check" size={12} strokeWidth={4} />
                </span>
              )}
            </span>
            <span className="kid-pill__text">
              <span className="kid-pill__name">{k.name}</span>
              {sub && <span className="kid-pill__sub">{sub(k)}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
