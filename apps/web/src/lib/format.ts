const MINUS = "\u2212";

export function fmtPts(n: number): string {
  return Math.abs(n) === n ? n.toLocaleString("en-US") : MINUS + Math.abs(n).toLocaleString("en-US");
}

/** "+20" / "−10" / "0" */
export function signed(n: number): string {
  if (n > 0) return "+" + n.toLocaleString("en-US");
  if (n < 0) return MINUS + Math.abs(n).toLocaleString("en-US");
  return "0";
}

function safeTz(tz: string | undefined): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

/** "2026-12-19" in the given time zone. */
export function dayKey(ms: number, tz?: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz(tz),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function fmtTime(ms: number, tz?: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}

/** "Today" / "Yesterday" / "Wed, Dec 16" relative to now, in the family zone. */
export function dayLabel(ms: number, tz?: string, now = Date.now()): string {
  const k = dayKey(ms, tz);
  if (k === dayKey(now, tz)) return "Today";
  if (k === dayKey(now - 86_400_000, tz)) return "Yesterday";
  const sameYear = k.slice(0, 4) === dayKey(now, tz).slice(0, 4);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz(tz),
    weekday: "short",
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  }).format(new Date(ms));
}

/** "4:12 PM" today, "Yesterday", or "Dec 16" — for compact rows. */
export function whenShort(ms: number, tz?: string, now = Date.now()): string {
  const label = dayLabel(ms, tz, now);
  if (label === "Today") return fmtTime(ms, tz);
  if (label === "Yesterday") return "Yesterday";
  return new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), month: "short", day: "numeric" }).format(new Date(ms));
}

/** "Saturday · Dec 19" */
export function todayHeading(tz?: string, now = Date.now()): string {
  const d = new Date(now);
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), weekday: "long" }).format(d);
  const md = new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), month: "short", day: "numeric" }).format(d);
  return `${wd} · ${md}`;
}

export function ago(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function possessive(name: string): string {
  return name.endsWith("s") ? `${name}\u2019` : `${name}\u2019s`;
}

/** "Milo" / "Milo & June" / "Milo, June & Theo" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}
