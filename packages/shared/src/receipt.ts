import { DEFAULT_REMAINING_LIFE_YEARS } from "./schema.js";
import type { DayKey, RankTier, ReceiptAppBreakdown, ReceiptData, RotStage } from "./types.js";

/** Converts scroll pixels at CSS 96 DPI (~2.54cm per 96px) into approximate metres. */
export function pixelsToMetres(scrollPixels: number): number {
  if (!Number.isFinite(scrollPixels) || scrollPixels <= 0) {
    return 0;
  }
  const metres = (scrollPixels / 96) * 0.0254;
  return Math.round(metres * 10) / 10;
}

/**
 * Projects cumulative years spent over `remainingLifeYears` at `dailyMinutes`/day.
 * Always framed as "if this continues".
 */
export function projectLifetimeYears(
  dailyMinutes: number,
  remainingLifeYears: number = DEFAULT_REMAINING_LIFE_YEARS,
): number {
  if (!Number.isFinite(dailyMinutes) || dailyMinutes <= 0) {
    return 0;
  }
  const clampedYears = Math.max(1, Math.min(100, remainingLifeYears));
  const years = (dailyMinutes / (24 * 60)) * clampedYears;
  return Math.round(years * 10) / 10;
}

export const RANK_TIERS: readonly RankTier[] = [
  {
    id: "clean_monk",
    title: "Touch-Grass Certified",
    minDailyMins: 0,
    badge: "🌱",
    tagline: "Algorithm is punching air right now.",
  },
  {
    id: "dopamine_intern",
    title: "Dopamine Intern",
    minDailyMins: 15,
    badge: "🥬",
    tagline: "Just browsing. Totally in control.",
  },
  {
    id: "reel_associate",
    title: "Reel Associate",
    minDailyMins: 45,
    badge: "🥀",
    tagline: "Thumb has a mild gym routine.",
  },
  {
    id: "senior_reel_analyst",
    title: "Senior Reel Analyst",
    minDailyMins: 90,
    badge: "🍌",
    tagline: "Seen the same pasta recipe 4 times.",
  },
  {
    id: "vp_of_autoplay",
    title: "VP of Autoplay",
    minDailyMins: 150,
    badge: "🧟",
    tagline: "Attention span rented out by the hour.",
  },
  {
    id: "chief_doomscroll_officer",
    title: "Chief Doomscroll Officer",
    minDailyMins: 240,
    badge: "🪦",
    tagline: "Promoted by the recommendation engine.",
  },
] as const;

export function getRankTier(dailyMinutes: number): RankTier {
  const safeMins = Number.isFinite(dailyMinutes) ? Math.max(0, dailyMinutes) : 0;
  let matched = RANK_TIERS[0]!;
  for (const tier of RANK_TIERS) {
    if (safeMins >= tier.minDailyMins) {
      matched = tier;
    }
  }
  return matched;
}

export function getRotStage(rotPercent: number, extensionsGranted = 0): RotStage {
  if (extensionsGranted >= 2 && rotPercent >= 100) {
    return "compost";
  }
  if (rotPercent >= 100) {
    return "rotten";
  }
  if (rotPercent >= 85) {
    return "brown";
  }
  if (rotPercent >= 60) {
    return "wilting";
  }
  return "fresh";
}

export function buildReceiptData(input: {
  handle: string;
  dayKey: DayKey;
  apps: ReceiptAppBreakdown[];
  remainingLifeYears?: number;
  topExcuse?: string;
  reclaimedMinutes?: number;
}): ReceiptData {
  const clampedApps = input.apps.slice(0, 8).map((app) => ({
    ...app,
    minutes: Math.max(0, Math.min(1440, Math.round(app.minutes))),
    metres: Math.max(0, Math.round(app.metres * 10) / 10),
  }));

  const totalMinutes = clampedApps.reduce((sum, a) => sum + a.minutes, 0);
  const totalMetres = Math.round(clampedApps.reduce((sum, a) => sum + a.metres, 0) * 10) / 10;
  const remainingLifeYears = input.remainingLifeYears ?? DEFAULT_REMAINING_LIFE_YEARS;

  return {
    handle: input.handle.trim().slice(0, 32) || "anon",
    dayKey: input.dayKey,
    apps: clampedApps,
    totalMinutes,
    totalMetres,
    projectedYearsLost: projectLifetimeYears(totalMinutes, remainingLifeYears),
    remainingLifeYears,
    rank: getRankTier(totalMinutes),
    ...(input.topExcuse ? { topExcuse: input.topExcuse.trim().slice(0, 140) } : {}),
    ...(typeof input.reclaimedMinutes === "number"
      ? { reclaimedMinutes: Math.max(0, Math.min(1440, Math.round(input.reclaimedMinutes))) }
      : {}),
  };
}
