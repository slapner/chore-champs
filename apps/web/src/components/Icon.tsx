import { isIconKey, type Icon, type IconKey } from "../../shared/contract";

/** Chore / reward icons (24×24, 2px round stroke, currentColor). Keys match ICONS in the contract. */
export const CHORE_ICONS: Record<IconKey, string> = {
  bed: '<path d="M3 7v11M3 14h18M21 18v-5a3 3 0 0 0-3-3h-8v4M5.5 10.5h2.5a1 1 0 0 1 1 1v2.5"/>',
  dog: '<path d="M6.5 9.5a1.5 2 0 1 1 3 0a1.5 2 0 1 1-3 0M14.5 9.5a1.5 2 0 1 1 3 0a1.5 2 0 1 1-3 0M3.5 13a1.5 1.5 0 1 1 3 0a1.5 1.5 0 1 1-3 0M17.5 13a1.5 1.5 0 1 1 3 0a1.5 1.5 0 1 1-3 0M12 13c-3 0-5 3-5 5a2 2 0 0 0 2 2c1 0 2-.6 3-.6s2 .6 3 .6a2 2 0 0 0 2-2c0-2-2-5-5-5z"/>',
  dishes: '<path d="M5 3h14v18H5zM5 8h14M8 5.5h.01M11 5.5h.01M12 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8"/>',
  broom: '<path d="M15 2.5l-2.5 8M8 10.5h8l1.5 3.5h-11zM6.5 14L5 21h14l-1.5-7M9.5 17.5V21M12 17v4M14.5 17.5V21"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21a2 2 0 0 1 2-2h13v2M8 7h7"/>',
  trash: '<path d="M4 7h16M10 3h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  pot: '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h2M20 10h2M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  plant: '<path d="M12 21v-9M12 12c0-4 3-7 8-7 0 4-3 7-8 7zM12 15c0-3-2.5-5.5-7-5.5 0 3 2.5 5.5 7 5.5zM7 21h10"/>',
  laundry: '<path d="M8.5 3.5L3 6.5l2 4.5 2.5-1V20.5h9V10l2.5 1 2-4.5-5.5-3a3.5 3.5 0 0 1-7 0z"/>',
  car: '<path d="M5 11l1.8-4.5A2 2 0 0 1 8.7 5h6.6a2 2 0 0 1 1.9 1.5L19 11M3 11h18v6H3zM6.5 14h1M16.5 14h1"/><path d="M5 17v2.5M19 17v2.5"/>',
  alert: '<path d="M12 3.5L2.5 20h19zM12 10v4.5M12 17.5h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  film: '<path d="M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4"/>',
  screen: '<path d="M3 5h18v11H3zM8 20h8M12 16v4M12 8v3l2 1.5"/>',
  icecream: '<path d="M7.5 10a4.5 4.5 0 0 1 9 0zM7.5 10l4.5 11 4.5-11"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  lego: '<path d="M3 10h18v9H3zM6 10V7h4v3M14 10V7h4v3"/>',
  gift: '<rect x="3" y="8" width="18" height="5" rx="1.5"/><path d="M5 13v7h14v-7M12 8v12M12 8C10 4 6 4 6 6.5S12 8 12 8zm0 0c2-4 6-4 6-1.5S12 8 12 8z"/>',
  pizza: '<path d="M12 3c-3.5 0-6.7 1.2-9 3.2L12 21l9-14.8A13.6 13.6 0 0 0 12 3z"/><path d="M5 9.3A11 11 0 0 1 12 7a11 11 0 0 1 7 2.3M10 12h.01M14 14.5h.01M12 17h.01"/>',
  game: '<path d="M7 8h10a4.5 4.5 0 0 1 4.5 4.5v.5a3.5 3.5 0 0 1-6.4 2L14 13.5h-4L8.9 15a3.5 3.5 0 0 1-6.4-2v-.5A4.5 4.5 0 0 1 7 8z"/><path d="M7.5 10.5v3M6 12h3M15.5 11.5h.01M17.5 13h.01"/>',
};

export const ICON_LABELS: Record<IconKey, string> = {
  bed: "Bed", dog: "Pet", dishes: "Dishes", broom: "Broom", book: "Book", trash: "Trash", pot: "Cooking",
  heart: "Heart", star: "Star", plant: "Plant", laundry: "Laundry", car: "Car", alert: "Warning", clock: "Clock",
  film: "Movie", screen: "Screen", icecream: "Ice cream", moon: "Moon", lego: "Bricks", gift: "Gift", pizza: "Pizza", game: "Game",
};

/** UI glyphs. */
const UI = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  chores: '<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5 2.5-3M3.5 12l1.5 1.5 2.5-3M3.5 18l1.5 1.5 2.5-3"/>',
  rewards: CHORE_ICONS.gift,
  history: CHORE_ICONS.clock,
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  backspace: '<path d="M21 5H9l-6 7 6 7h12z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  logout: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
} as const;
export type UiIconName = keyof typeof UI;

interface Props {
  size?: number;
  strokeWidth?: number;
  className?: string;
  label?: string;
}

function Svg({ markup, size = 22, strokeWidth = 2, className, label }: Props & { markup: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

/** Emoji drawn as text in a size×size box so it lines up with the drawn icons. */
export function EmojiGlyph({ emoji, size = 22, className, label }: { emoji: string; size?: number; className?: string; label?: string }) {
  return (
    <span
      className={"emoji-glyph" + (className ? " " + className : "")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.92) }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {emoji}
    </span>
  );
}

/** A chore / reward / goal icon: a drawn key (ICONS) or any emoji. */
export function ChoreIcon({ icon, ...p }: Props & { icon: Icon }) {
  if (!isIconKey(icon)) return icon ? <EmojiGlyph emoji={icon} size={p.size} className={p.className} label={p.label} /> : <Svg markup={CHORE_ICONS.star} {...p} />;
  return <Svg markup={CHORE_ICONS[icon] ?? CHORE_ICONS.star} {...p} />;
}

export function UiIcon({ name, ...p }: Props & { name: UiIconName }) {
  return <Svg markup={UI[name]} {...p} />;
}

/** The yellow wordmark star. */
export function StarMark({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"
        fill="#FFC23C"
        stroke="#14212B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
