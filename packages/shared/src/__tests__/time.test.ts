import { describe, expect, it } from "vitest";
import { computeElapsedMs, getDayKey, getLocalWallClockParts, isCareHours } from "../time.js";

describe("getDayKey (4 AM local boundary, DST, timezones)", () => {
  it("keeps 00:00 through 03:59:59.999 on the previous day in UTC", () => {
    const justBeforeRollover = Date.UTC(2026, 11, 6, 3, 59, 59, 999); // Dec 6 03:59:59.999 UTC
    const exactRollover = Date.UTC(2026, 11, 6, 4, 0, 0, 0); // Dec 6 04:00:00.000 UTC

    expect(getDayKey(justBeforeRollover, "UTC")).toBe("2026-12-05");
    expect(getDayKey(exactRollover, "UTC")).toBe("2026-12-06");
  });

  it("handles month and year boundaries when before 4 AM", () => {
    const newYearsEarly = Date.UTC(2026, 0, 1, 2, 30, 0); // Jan 1 02:30 UTC
    const leapMarchEarly = Date.UTC(2024, 2, 1, 3, 59, 0); // Mar 1 2024 03:59 UTC (leap year)
    const nonLeapMarchEarly = Date.UTC(2025, 2, 1, 3, 59, 0); // Mar 1 2025 03:59 UTC

    expect(getDayKey(newYearsEarly, "UTC")).toBe("2025-12-31");
    expect(getDayKey(leapMarchEarly, "UTC")).toBe("2024-02-29");
    expect(getDayKey(nonLeapMarchEarly, "UTC")).toBe("2025-02-28");
  });

  it("handles spring-forward DST (23-hour day in America/New_York: 2026-03-08)", () => {
    // 2026-03-08 02:00 EST -> 03:00 EDT
    // 01:59 EST = 06:59 UTC
    const beforeJump = Date.UTC(2026, 2, 8, 6, 59, 0);
    // 03:00 EDT = 07:00 UTC (2 AM does not exist)
    const afterJump = Date.UTC(2026, 2, 8, 7, 0, 0);
    // 03:59 EDT = 07:59 UTC
    const beforeFourAmEdt = Date.UTC(2026, 2, 8, 7, 59, 59);
    // 04:00 EDT = 08:00 UTC
    const atFourAmEdt = Date.UTC(2026, 2, 8, 8, 0, 0);

    expect(getDayKey(beforeJump, "America/New_York")).toBe("2026-03-07");
    expect(getDayKey(afterJump, "America/New_York")).toBe("2026-03-07");
    expect(getDayKey(beforeFourAmEdt, "America/New_York")).toBe("2026-03-07");
    expect(getDayKey(atFourAmEdt, "America/New_York")).toBe("2026-03-08");
  });

  it("handles fall-back DST (25-hour day in America/New_York: 2026-11-01)", () => {
    // 2026-11-01 01:30 EDT = 05:30 UTC
    const firstOneThirty = Date.UTC(2026, 10, 1, 5, 30, 0);
    // 2026-11-01 01:30 EST = 06:30 UTC
    const secondOneThirty = Date.UTC(2026, 10, 1, 6, 30, 0);
    // 2026-11-01 03:59 EST = 08:59 UTC
    const beforeFourAmEst = Date.UTC(2026, 10, 1, 8, 59, 0);
    // 2026-11-01 04:00 EST = 09:00 UTC
    const atFourAmEst = Date.UTC(2026, 10, 1, 9, 0, 0);

    expect(getDayKey(firstOneThirty, "America/New_York")).toBe("2026-10-31");
    expect(getDayKey(secondOneThirty, "America/New_York")).toBe("2026-10-31");
    expect(getDayKey(beforeFourAmEst, "America/New_York")).toBe("2026-10-31");
    expect(getDayKey(atFourAmEst, "America/New_York")).toBe("2026-11-01");
  });

  it("reflects timezone changes for the same UTC instant", () => {
    // 2026-12-06 23:00 UTC:
    // - UTC: 23:00 -> 2026-12-06
    // - Asia/Kolkata (+05:30): Dec 7 04:30 -> 2026-12-07
    // - America/Los_Angeles (-08:00): Dec 6 15:00 -> 2026-12-06
    const instant = Date.UTC(2026, 11, 6, 23, 0, 0);

    expect(getDayKey(instant, "UTC")).toBe("2026-12-06");
    expect(getDayKey(instant, "Asia/Kolkata")).toBe("2026-12-07");
    expect(getDayKey(instant, "America/Los_Angeles")).toBe("2026-12-06");
  });

  it("throws RangeError on non-finite timestamps", () => {
    expect(() => getDayKey(Number.NaN, "UTC")).toThrow(RangeError);
    expect(() => getDayKey(Number.POSITIVE_INFINITY, "UTC")).toThrow(RangeError);
  });
});

describe("isCareHours and elapsed ms helpers", () => {
  it("flags 01:00 to 03:59 local time as care hours", () => {
    expect(isCareHours(Date.UTC(2026, 11, 6, 0, 59, 0), "UTC")).toBe(false);
    expect(isCareHours(Date.UTC(2026, 11, 6, 1, 0, 0), "UTC")).toBe(true);
    expect(isCareHours(Date.UTC(2026, 11, 6, 3, 59, 59), "UTC")).toBe(true);
    expect(isCareHours(Date.UTC(2026, 11, 6, 4, 0, 0), "UTC")).toBe(false);
  });

  it("normalizes local wall-clock parts", () => {
    const parts = getLocalWallClockParts(Date.UTC(2026, 11, 6, 0, 5, 9), "UTC");
    expect(parts).toEqual({
      year: 2026,
      month: 12,
      day: 6,
      hour: 0,
      minute: 5,
      second: 9,
    });
  });

  it("computes non-negative elapsed milliseconds safely", () => {
    expect(computeElapsedMs(null, 5000)).toBe(0);
    expect(computeElapsedMs(5000, 4000)).toBe(0);
    expect(computeElapsedMs(1000, 3500)).toBe(2500);
  });
});
