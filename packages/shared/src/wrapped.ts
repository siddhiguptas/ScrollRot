import { DEFAULT_DAILY_LIMIT_MINS, DEFAULT_REMAINING_LIFE_YEARS } from "./schema.js";
import { getRankTier } from "./receipt.js";
import { pixelsToMetres, projectLifetimeYears } from "./receipt.js";
import { getDayKey, getLocalWallClockParts } from "./time.js";
import type { DailyStats, DayKey, EpochMs, ExcuseEntry, RankTier } from "./types.js";

export interface WeeklySummarySiteRow {
  site: string;
  minutes: number;
}

export interface WeeklySundaySummary {
  startDayKey: DayKey;
  endDayKey: DayKey;
  isSunday: boolean;
  daysTracked: number;
  cleanDays: number;
  totalMinutes: number;
  totalMetres: number;
  totalItems: number;
  reclaimedHours: number;
  blocksTriggered: number;
  excusesLogged: number;
  topSite: string | null;
  siteBreakdown: WeeklySummarySiteRow[];
  rankTier: RankTier;
  roastHeadline: string;
}

export interface ScrollRotWrappedSummary {
  year: number;
  daysTracked: number;
  totalMinutes: number;
  totalHoursScrolled: number;
  totalHoursReclaimed: number;
  totalMetres: number;
  everestClimbs: number;
  projectedYearsIfContinued: number;
  longestCleanStreakDays: number;
  cleanDays: number;
  topSite: string | null;
  topExcuse: string | null;
  lateNightExcuseSharePercent: number;
  rankTier: RankTier;
  shareSummaryText: string;
}

function sumSiteSeconds(stats: DailyStats): number {
  return Object.values(stats.secondsBySite).reduce((sum, s) => sum + Math.max(0, s), 0);
}

/**
 * Builds the 7-day Sunday Receipt summary across the trailing 7 logical days.
 */
export function buildWeeklySummary(
  dailyStats: Record<DayKey, DailyStats>,
  excuses: readonly ExcuseEntry[] = [],
  budgetMins: number = DEFAULT_DAILY_LIMIT_MINS,
  nowMs: EpochMs = Date.now(),
  tz?: string,
): WeeklySundaySummary {
  const safeBudget = Math.max(1, budgetMins);
  const parts = getLocalWallClockParts(nowMs, tz);
  const isSunday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay() === 0;

  const dayKeys: DayKey[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    dayKeys.push(getDayKey(nowMs - offset * 24 * 60 * 60 * 1000, tz));
  }

  let totalSeconds = 0;
  let totalPixels = 0;
  let totalItems = 0;
  let totalBlocks = 0;
  let daysTracked = 0;
  let cleanDays = 0;
  let reclaimedMins = 0;
  const siteSecs: Record<string, number> = {};

  for (const key of dayKeys) {
    const entry = dailyStats[key];
    if (!entry) continue;
    const secs = sumSiteSeconds(entry);
    const mins = Math.round(secs / 60);
    if (secs > 0 || entry.blocksTriggered > 0 || entry.scrollPixels > 0) {
      daysTracked += 1;
      if (mins <= safeBudget && entry.extensionsGranted === 0) {
        cleanDays += 1;
      }
      reclaimedMins += Math.max(0, safeBudget - mins);
    }
    totalSeconds += secs;
    totalPixels += entry.scrollPixels;
    totalItems += entry.itemsAdvanced;
    totalBlocks += entry.blocksTriggered;
    for (const [site, s] of Object.entries(entry.secondsBySite)) {
      siteSecs[site] = (siteSecs[site] ?? 0) + s;
    }
  }

  const totalMinutes = Math.round(totalSeconds / 60);
  const totalMetres = pixelsToMetres(totalPixels);
  const reclaimedHours = Math.round((reclaimedMins / 60) * 10) / 10;

  const weekStartMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const excusesLogged = excuses.filter((e) => e.ts >= weekStartMs && e.ts <= nowMs).length;

  const siteBreakdown = Object.entries(siteSecs)
    .map(([site, s]) => ({ site, minutes: Math.round(s / 60) }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  const topSite = siteBreakdown[0]?.site ?? null;
  const dailyAvg = daysTracked > 0 ? totalMinutes / daysTracked : totalMinutes / 7;
  const rankTier = getRankTier(dailyAvg);

  const roastHeadline =
    cleanDays >= 5
      ? `${cleanDays}/7 clean days — the algorithm is filing for unemployment.`
      : totalMinutes === 0
        ? "Zero minutes doomed this week. Suspiciously disciplined."
        : topSite
          ? `${totalMinutes}m this week (~${Math.round(totalMetres)}m). ${topSite} owed you rent.`
          : `${totalMinutes}m scrolled across 7 days (~${Math.round(totalMetres)}m).`;

  return {
    startDayKey: dayKeys[0]!,
    endDayKey: dayKeys[dayKeys.length - 1]!,
    isSunday,
    daysTracked,
    cleanDays,
    totalMinutes,
    totalMetres,
    totalItems,
    reclaimedHours,
    blocksTriggered: totalBlocks,
    excusesLogged,
    topSite,
    siteBreakdown,
    rankTier,
    roastHeadline,
  };
}

/**
 * Builds the annual ScrollRot Wrapped rollup from local history for `targetYear`.
 */
export function buildYearlyWrapped(
  dailyStats: Record<DayKey, DailyStats>,
  excuses: readonly ExcuseEntry[] = [],
  budgetMins: number = DEFAULT_DAILY_LIMIT_MINS,
  targetYear: number = new Date().getFullYear(),
  remainingLifeYears: number = DEFAULT_REMAINING_LIFE_YEARS,
  tz?: string,
): ScrollRotWrappedSummary {
  const safeBudget = Math.max(1, budgetMins);
  const yearPrefix = `${targetYear}-`;

  const sortedKeys = Object.keys(dailyStats)
    .filter((k) => k.startsWith(yearPrefix))
    .sort();

  let totalSeconds = 0;
  let totalPixels = 0;
  let daysTracked = 0;
  let cleanDays = 0;
  let currentStreak = 0;
  let longestCleanStreakDays = 0;
  let reclaimedMins = 0;
  const siteSecs: Record<string, number> = {};

  for (const key of sortedKeys) {
    const entry = dailyStats[key];
    if (!entry) continue;
    const secs = sumSiteSeconds(entry);
    const mins = Math.round(secs / 60);
    const active = secs > 0 || entry.blocksTriggered > 0 || entry.scrollPixels > 0;
    if (active) {
      daysTracked += 1;
      reclaimedMins += Math.max(0, safeBudget - mins);
      if (mins <= safeBudget && entry.extensionsGranted === 0) {
        cleanDays += 1;
        currentStreak += 1;
        if (currentStreak > longestCleanStreakDays) {
          longestCleanStreakDays = currentStreak;
        }
      } else {
        currentStreak = 0;
      }
    }
    totalSeconds += secs;
    totalPixels += entry.scrollPixels;
    for (const [site, s] of Object.entries(entry.secondsBySite)) {
      siteSecs[site] = (siteSecs[site] ?? 0) + s;
    }
  }

  const totalMinutes = Math.round(totalSeconds / 60);
  const totalHoursScrolled = Math.round((totalMinutes / 60) * 10) / 10;
  const totalHoursReclaimed = Math.round((reclaimedMins / 60) * 10) / 10;
  const totalMetres = pixelsToMetres(totalPixels);
  const everestClimbs = Math.round((totalMetres / 8849) * 100) / 100;

  const yearExcuses = excuses.filter((e) => {
    const k = getDayKey(e.ts, tz);
    return k.startsWith(yearPrefix);
  });

  const lateCount = yearExcuses.filter((e) => {
    const h = getLocalWallClockParts(e.ts, tz).hour;
    return h >= 23 || h < 4;
  }).length;

  const lateNightExcuseSharePercent =
    yearExcuses.length > 0 ? Math.round((lateCount / yearExcuses.length) * 100) : 0;

  const sortedSites = Object.entries(siteSecs).sort((a, b) => b[1] - a[1]);
  const topSite = sortedSites[0]?.[0] ?? null;
  const topExcuse = yearExcuses[yearExcuses.length - 1]?.text ?? null;

  const avgDailyMins = daysTracked > 0 ? totalMinutes / daysTracked : 0;
  const rankTier = getRankTier(avgDailyMins);
  const projectedYearsIfContinued = projectLifetimeYears(avgDailyMins, remainingLifeYears);

  const shareSummaryText = [
    `ScrollRot Wrapped ${targetYear} ${rankTier.badge}`,
    `${totalHoursScrolled}h doomed · ${totalHoursReclaimed}h reclaimed`,
    `Thumb distance: ~${Math.round(totalMetres)}m (${everestClimbs}x Mt. Everest)`,
    `Best clean streak: ${longestCleanStreakDays} days`,
    `Rank: ${rankTier.title}`,
  ].join("\n");

  return {
    year: targetYear,
    daysTracked,
    totalMinutes,
    totalHoursScrolled,
    totalHoursReclaimed,
    totalMetres,
    everestClimbs,
    projectedYearsIfContinued,
    longestCleanStreakDays,
    cleanDays,
    topSite,
    topExcuse,
    lateNightExcuseSharePercent,
    rankTier,
    shareSummaryText,
  };
}
