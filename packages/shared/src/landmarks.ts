import { DEFAULT_REMAINING_LIFE_YEARS } from "./schema.js";
import type { LandmarkPack, LifetimeBasis } from "./types.js";

export interface LandmarkItem {
  name: string;
  metres: number;
}

export type ResolvedLandmarkPack = Exclude<LandmarkPack, "auto">;

export const LANDMARK_PACKS: Record<ResolvedLandmarkPack, readonly LandmarkItem[]> = {
  india: [
    { name: "India Gate", metres: 42 },
    { name: "Qutub Minar", metres: 73 },
    { name: "Statue of Unity", metres: 182 },
    { name: "Howrah Bridge", metres: 705 },
    { name: "Marine Drive", metres: 3600 },
  ],
  us: [
    { name: "Statue of Liberty", metres: 93 },
    { name: "Washington Monument", metres: 169 },
    { name: "Golden Gate Tower", metres: 227 },
    { name: "Empire State Building", metres: 381 },
    { name: "Brooklyn Bridge", metres: 1834 },
  ],
  uk: [
    { name: "Nelson's Column", metres: 52 },
    { name: "Tower Bridge", metres: 65 },
    { name: "Big Ben", metres: 96 },
    { name: "London Eye", metres: 135 },
    { name: "The Shard", metres: 310 },
  ],
  generic: [
    { name: "Blue Whale", metres: 30 },
    { name: "Football Pitch", metres: 105 },
    { name: "Eiffel Tower", metres: 330 },
    { name: "Burj Khalifa", metres: 828 },
    { name: "10K Run", metres: 10000 },
  ],
};

export function resolveLandmarkPack(
  pack: LandmarkPack,
  tz: string = Intl.DateTimeFormat().resolvedOptions().timeZone,
): ResolvedLandmarkPack {
  if (pack !== "auto") {
    return pack;
  }
  const lower = tz.toLowerCase();
  if (lower.includes("kolkata") || lower.includes("calcutta") || lower.includes("india")) {
    return "india";
  }
  if (lower.includes("london") || lower.includes("uk") || lower.includes("belfast")) {
    return "uk";
  }
  if (lower.startsWith("america/")) {
    return "us";
  }
  return "generic";
}

export function pickLandmark(
  metres: number,
  pack: LandmarkPack = "auto",
  tz?: string,
): LandmarkItem {
  const resolved = resolveLandmarkPack(pack, tz);
  const items = LANDMARK_PACKS[resolved];
  if (metres <= 0) {
    return items[0]!;
  }
  let best = items[0]!;
  let bestDiff = Math.abs(metres - best.metres);
  for (const item of items) {
    const diff = Math.abs(metres - item.metres);
    if (diff < bestDiff) {
      best = item;
      bestDiff = diff;
    }
  }
  return best;
}

export function formatEverydayComparison(
  metres: number,
  pack: LandmarkPack = "auto",
  tz?: string,
): string {
  const safeMetres = Math.max(0, Math.round(metres * 10) / 10);
  const landmark = pickLandmark(safeMetres, pack, tz);
  return `Scrolled ~${safeMetres}m today (approx · ${landmark.name}: ${landmark.metres}m)`;
}

export function formatTechComparison(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 15) {
    return `${mins}m today ≈ 1 quick coffee standup`;
  }
  const leetcodes = Math.max(1, Math.round(mins / 25));
  const prReviews = Math.max(1, Math.round(mins / 20));
  return `${mins} mins lost today ≈ ${leetcodes} LeetCode Medium${leetcodes === 1 ? "" : "s"} or ${prReviews} PR review${prReviews === 1 ? "" : "s"}`;
}

export interface LifetimeProjection {
  years: number;
  basis: LifetimeBasis;
  basisLabel: string;
  dailyAverageMinutes: number;
  remainingLifeYears: number;
  assumptionString: string;
  headline: string;
}

export function formatLifetimeProjection(input: {
  dailyAverageMinutes: number;
  remainingLifeYears?: number;
  basis?: LifetimeBasis;
}): LifetimeProjection {
  const basis: LifetimeBasis = input.basis ?? "24h";
  const remainingLifeYears = Math.max(
    1,
    Math.min(100, input.remainingLifeYears ?? DEFAULT_REMAINING_LIFE_YEARS),
  );
  const dailyAverageMinutes = Math.max(
    0,
    Number.isFinite(input.dailyAverageMinutes) ? input.dailyAverageMinutes : 0,
  );
  const minutesPerDayBasis = basis === "16h_waking" ? 16 * 60 : 24 * 60;
  const basisLabel = basis === "16h_waking" ? "16h waking day" : "24h day";

  const rawYears = (dailyAverageMinutes / minutesPerDayBasis) * remainingLifeYears;
  const years = Math.round(rawYears * 10) / 10;

  const assumptionString = `Basis: ${basisLabel} (${minutesPerDayBasis} min/day), assuming ${Math.round(dailyAverageMinutes)} min/day continues over ${remainingLifeYears} remaining years.`;
  const headline =
    years <= 0
      ? "At this pace, your timeline stays yours."
      : `If this continues, you'd spend ~${years} years on short-form video (${basisLabel} basis).`;

  return {
    years,
    basis,
    basisLabel,
    dailyAverageMinutes: Math.round(dailyAverageMinutes),
    remainingLifeYears,
    assumptionString,
    headline,
  };
}
