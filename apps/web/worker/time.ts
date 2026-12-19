/** Offset (ms) of `timeZone` from UTC at instant `t`: local wall-clock − UTC. */
function tzOffset(t: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(t / 1000) * 1000;
}

/** Local calendar date (y, m 1-based, d) of instant t in timeZone. */
function localDate(t: number, timeZone: string): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** UTC instant of local midnight on the given local date (handles DST; d may overflow, Date.UTC normalizes). */
function localMidnight(y: number, m: number, d: number, timeZone: string): number {
  const wall = Date.UTC(y, m - 1, d);
  let t = wall - tzOffset(wall, timeZone);
  t = wall - tzOffset(t, timeZone); // second pass in case the offset differs at the real instant
  return t;
}

/**
 * The 8 boundaries of the current week in `timeZone`: [Sun 00:00, Mon 00:00, …, next Sun 00:00].
 * Day i is [b[i], b[i+1]). Weeks start Sunday.
 */
export function weekBoundaries(now: number, timeZone: string): number[] {
  const { y, m, d } = localDate(now, timeZone);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return Array.from({ length: 8 }, (_, i) => localMidnight(y, m, d - dow + i, timeZone));
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
