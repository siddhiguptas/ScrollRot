import type { DayKey, EpochMs } from "./types.js";

/** ScrollRot logical day rolls over at 04:00 local wall-clock time. */
export const DAY_BOUNDARY_HOUR = 4;

export interface LocalWallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getWallClockFormatter(tz?: string): Intl.DateTimeFormat {
  const key = tz ?? "__local__";
  const cached = formatterCache.get(key);
  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat("en-CA", {
    ...(tz ? { timeZone: tz } : {}),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  formatterCache.set(key, formatter);
  return formatter;
}

/**
 * Extracts local wall-clock parts for a UTC millisecond timestamp in `tz`
 * (or the host's current local timezone when `tz` is omitted).
 */
export function getLocalWallClockParts(
  now: EpochMs = Date.now(),
  tz?: string,
): LocalWallClockParts {
  if (!Number.isFinite(now)) {
    throw new RangeError(`Expected finite epoch milliseconds, got ${String(now)}`);
  }

  const parts = getWallClockFormatter(tz).formatToParts(new Date(now));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }

  const rawHour = map.hour ?? 0;
  return {
    year: map.year ?? 1970,
    month: map.month ?? 1,
    day: map.day ?? 1,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: map.minute ?? 0,
    second: map.second ?? 0,
  };
}

/**
 * Computes the ScrollRot day key (`YYYY-MM-DD`) using a 04:00 AM local boundary.
 * Uses calendar arithmetic on wall-clock parts rather than `now - 4h` so 23h/25h
 * DST transitions and midnight timezone shifts never skew the rollover hour.
 */
export function getDayKey(now: EpochMs = Date.now(), tz?: string): DayKey {
  const { year, month, day, hour } = getLocalWallClockParts(now, tz);
  const adjustedDay = hour < DAY_BOUNDARY_HOUR ? day - 1 : day;
  const calendarDate = new Date(Date.UTC(year, month - 1, adjustedDay));

  const y = String(calendarDate.getUTCFullYear()).padStart(4, "0");
  const m = String(calendarDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(calendarDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Returns true between 01:00 and 03:59 local time (late-night care override window). */
export function isCareHours(now: EpochMs = Date.now(), tz?: string): boolean {
  const { hour } = getLocalWallClockParts(now, tz);
  return hour >= 1 && hour < DAY_BOUNDARY_HOUR;
}

/**
 * Computes non-negative elapsed milliseconds between two epoch-ms timestamps.
 * Guards against clock skew or stale timestamps.
 */
export function computeElapsedMs(fromMs: EpochMs | null, toMs: EpochMs): number {
  if (fromMs === null || !Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return 0;
  }
  return Math.max(0, toMs - fromMs);
}
