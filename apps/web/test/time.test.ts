import { expect, it } from "vitest";
import { weekBoundaries } from "../worker/time.ts";

it("computes Sunday-start weeks in the family time zone", () => {
  // Wed 2026-12-16 15:00 UTC = 09:00 in Chicago (UTC-6). Week starts Sun 2026-12-13 00:00 CST = 06:00Z.
  const b = weekBoundaries(Date.UTC(2026, 11, 16, 15), "America/Chicago");
  expect(new Date(b[0]!).toISOString()).toBe("2026-12-13T06:00:00.000Z");
  expect(new Date(b[7]!).toISOString()).toBe("2026-12-20T06:00:00.000Z");
});

it("handles the DST change inside a week", () => {
  // US DST starts Sun 2026-03-08. Week of Mar 8: Sun 00:00 CST (06:00Z), Mon 00:00 CDT (05:00Z).
  const b = weekBoundaries(Date.UTC(2026, 2, 10, 12), "America/Chicago");
  expect(new Date(b[0]!).toISOString()).toBe("2026-03-08T06:00:00.000Z");
  expect(new Date(b[1]!).toISOString()).toBe("2026-03-09T05:00:00.000Z");
  expect(b[1]! - b[0]!).toBe(23 * 3600 * 1000);
});

it("treats a Saturday-night local time as the same week (UTC already Sunday)", () => {
  // Sat 2026-12-19 22:00 CST = Sun 04:00Z.
  const b = weekBoundaries(Date.UTC(2026, 11, 20, 4), "America/Chicago");
  expect(new Date(b[0]!).toISOString()).toBe("2026-12-13T06:00:00.000Z");
});
