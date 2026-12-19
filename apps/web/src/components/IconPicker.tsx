import { ICONS, type Icon } from "../../shared/contract";
import { ChoreIcon, ICON_LABELS } from "./Icon";

/** Scrollable 6-column grid of every contract icon, current choice first-row-visible. */
export function IconPicker({ value, onChange, prefer }: { value: Icon; onChange: (i: Icon) => void; prefer?: readonly Icon[] }) {
  const order = prefer ? [...prefer, ...ICONS.filter((i) => !prefer.includes(i))] : [...ICONS];
  return (
    <div className="icon-picker" role="radiogroup" aria-label="Icon">
      {order.map((ic) => (
        <button
          key={ic}
          type="button"
          role="radio"
          aria-checked={value === ic}
          aria-label={ICON_LABELS[ic]}
          className={"icon-choice" + (value === ic ? " is-on" : "")}
          onClick={() => onChange(ic)}
        >
          <ChoreIcon icon={ic} size={22} />
        </button>
      ))}
    </div>
  );
}

export const CHORE_ICON_ORDER: readonly Icon[] = ["broom", "bed", "dishes", "trash", "book", "heart", "dog", "pot", "laundry", "plant", "car", "star", "alert", "clock"];
export const REWARD_ICON_ORDER: readonly Icon[] = ["film", "screen", "icecream", "moon", "lego", "gift", "pizza", "game", "star", "heart"];
