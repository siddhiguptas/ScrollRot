import {
  computeElapsedMs,
  getDayKey,
  getLocalWallClockParts,
  isCareHours,
  type DayKey,
  type EpochMs,
} from "@scrollrot/shared";

export { computeElapsedMs, getDayKey, getLocalWallClockParts, isCareHours };

export function nowMs(): EpochMs {
  return Date.now();
}

export function getHostTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function getTodayKey(now: EpochMs = nowMs()): DayKey {
  return getDayKey(now, getHostTimeZone());
}
