import { useMemo, useState, type KeyboardEvent } from "react";
import { ICONS, isIconKey, type Icon } from "../../shared/contract";
import { EMOJI, EMOJI_BY_CHAR, EMOJI_CATEGORIES, searchEmoji, type EmojiCategoryId } from "../lib/emojiData";
import { suggestIcons } from "../lib/iconSuggest";
import { ChoreIcon, ICON_LABELS, UiIcon } from "./Icon";

export const CHORE_ICON_ORDER: readonly Icon[] = ["broom", "bed", "dishes", "trash", "book", "heart", "dog", "pot", "laundry", "plant", "car", "star", "🦷", "🧺", "alert", "clock"];
export const REWARD_ICON_ORDER: readonly Icon[] = ["film", "screen", "icecream", "moon", "lego", "gift", "pizza", "game", "🎢", "🍩", "star", "heart"];

const SUGGEST_COUNT = 12;

export function iconLabel(icon: Icon): string {
  if (isIconKey(icon)) return ICON_LABELS[icon];
  return EMOJI_BY_CHAR.get(icon)?.name ?? icon;
}

/**
 * Auto-pick state for a sheet: until the parent picks an icon by hand, the icon follows the title.
 * Start `manual` when editing something that already has an icon so opening it never changes it.
 */
export function useIconAuto(startManual: boolean) {
  const [manual, setManual] = useState(startManual);
  /** The icon to use after the title changes to `title`. Keeps `current` when nothing matches. */
  const iconFor = (title: string, current: Icon): Icon => (manual ? current : (suggestIcons(title, [], 1)[0] ?? current));
  return { manual, setManual, iconFor };
}

interface Props {
  value: Icon;
  /** Called when the parent taps an icon by hand. */
  onPick: (i: Icon) => void;
  /** The title being typed; drives the suggestions. */
  text: string;
  /** Shown when the title is empty or matches little. */
  fallback?: readonly Icon[];
  /** True while the icon is still following the title. */
  auto: boolean;
  /** Turn auto-pick back on (parent re-picks the top suggestion). */
  onAuto: (top: Icon | null) => void;
}

type Tab = "drawn" | EmojiCategoryId;

/** Title-driven icon suggestions plus a full browser (drawn icons + categorised emoji with search). */
export function IconPicker({ value, onPick, text, fallback = CHORE_ICON_ORDER, auto, onAuto }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("drawn");
  const [query, setQuery] = useState("");

  const matched = useMemo(() => suggestIcons(text, [], SUGGEST_COUNT), [text]);
  const suggestions = useMemo(() => {
    const list = [...matched];
    for (const f of fallback) {
      if (list.length >= SUGGEST_COUNT) break;
      if (!list.includes(f)) list.push(f);
    }
    // Always show the current choice so it's visibly selected.
    if (!list.includes(value)) list.splice(SUGGEST_COUNT - 1, 1, value);
    return list.slice(0, SUGGEST_COUNT);
  }, [matched, fallback, value]);

  const browse: Icon[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const drawn = ICONS.filter((k) => k.startsWith(q) || ICON_LABELS[k].toLowerCase().split(" ").some((w) => w.startsWith(q)));
      const fromTable = suggestIcons(q, [], 24, true);
      const fromNames = searchEmoji(q).map((e) => e.emoji);
      return [...new Set<Icon>([...drawn, ...fromTable, ...fromNames])];
    }
    if (tab === "drawn") return [...ICONS];
    return [...new Set(EMOJI.filter((e) => e.cat === tab).map((e) => e.emoji))];
  }, [query, tab]);

  const hint = auto
    ? matched.length
      ? "Picked from the name. Tap another to change."
      : "Type a name and we’ll suggest icons."
    : null;

  const noSubmit = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.preventDefault();
  };

  const tile = (ic: Icon, key: string) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={value === ic}
      aria-label={iconLabel(ic)}
      title={iconLabel(ic)}
      className={"icon-choice" + (value === ic ? " is-on" : "")}
      onClick={() => onPick(ic)}
    >
      <ChoreIcon icon={ic} size={24} />
    </button>
  );

  return (
    <div className="smart-icons">
      <div className="smart-icons__hint">
        {hint ? (
          <span className={"smart-icons__auto" + (matched.length ? " is-on" : "")}>
            {matched.length > 0 && <span aria-hidden="true" className="smart-icons__spark">✨</span>}
            {hint}
          </span>
        ) : (
          <>
            <span className="smart-icons__manual">{matched[0] === value ? "Matches the name." : "Your pick. Tap any icon to change it."}</span>
            {matched.length > 0 && matched[0] !== value && (
              <button type="button" className="link-strong smart-icons__reauto" onClick={() => onAuto(matched[0] ?? null)}>
                Match the name
              </button>
            )}
          </>
        )}
      </div>

      <div className="icon-picker icon-picker--suggest" role="radiogroup" aria-label={matched.length ? "Suggested icons" : "Icons"}>
        {suggestions.map((ic) => tile(ic, "s" + ic))}
      </div>

      <button type="button" className="smart-icons__more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide all icons" : "More icons & emoji"}
        <span className={"smart-icons__chev" + (open ? " is-open" : "")} aria-hidden="true">
          <UiIcon name="chevron" size={16} strokeWidth={3} />
        </span>
      </button>

      {open && (
        <div className="emoji-browser">
          <input
            className="input input--search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={noSubmit}
            placeholder="Search: cake, swim, zoo…"
            aria-label="Search icons and emoji"
            enterKeyHint="search"
            autoComplete="off"
          />
          {!query.trim() && (
            <div className="emoji-browser__tabs" role="tablist" aria-label="Icon categories">
              <button type="button" role="tab" aria-selected={tab === "drawn"} className={"emoji-tab" + (tab === "drawn" ? " is-on" : "")} onClick={() => setTab("drawn")}>
                <ChoreIcon icon="star" size={16} strokeWidth={2.6} />
                Drawn
              </button>
              {EMOJI_CATEGORIES.map((c) => (
                <button key={c.id} type="button" role="tab" aria-selected={tab === c.id} className={"emoji-tab" + (tab === c.id ? " is-on" : "")} onClick={() => setTab(c.id)}>
                  <span aria-hidden="true">{c.icon}</span>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          {browse.length === 0 ? (
            <p className="help">No emoji called “{query.trim()}”. Try a simpler word.</p>
          ) : (
            <div className="icon-picker icon-picker--browse" role="radiogroup" aria-label="All icons">
              {browse.map((ic) => tile(ic, "b" + ic))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
