import { formatLifetimeProjection } from "./landmarks.js";
import { buildReceiptData } from "./receipt.js";
import { DEFAULT_REMAINING_LIFE_YEARS } from "./schema.js";
import type { DayKey, LifetimeBasis, ReceiptData } from "./types.js";

export type ReceiptShareMode = "roast" | "reclaimed";

export interface ReceiptTokenInput {
  handle: string;
  dayKey: DayKey;
  mode: ReceiptShareMode;
  basis: LifetimeBasis;
  reelsMins: number;
  shortsMins: number;
  tiktokMins: number;
  xMins: number;
  redditMins: number;
  reclaimedHours?: number;
  remainingLifeYears?: number;
  excuse?: string;
}

export const APPROX_METRES_PER_MINUTE = 18;
const MAX_MINUTES_PER_DAY = 1440;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function clampFiniteInt(val: unknown, min: number, max: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function sanitizeHandle(raw: unknown): string {
  if (typeof raw !== "string") return "scroller";
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-zA-Z0-9_.-]/g, "")
    .slice(0, 20);
  return cleaned || "scroller";
}

export function estimateMetresFromMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.round(minutes * APPROX_METRES_PER_MINUTE * 10) / 10;
}

/**
 * Validates and clamps arbitrary receipt inputs:
 * - Guards against NaN, Infinity, negative values, and >24h per app
 * - Proportionally scales down app minutes if total exceeds 1440m (24h)
 */
export function clampReceiptInput(raw: Partial<ReceiptTokenInput>): ReceiptTokenInput {
  let reelsMins = clampFiniteInt(raw.reelsMins, 0, MAX_MINUTES_PER_DAY);
  let shortsMins = clampFiniteInt(raw.shortsMins, 0, MAX_MINUTES_PER_DAY);
  let tiktokMins = clampFiniteInt(raw.tiktokMins, 0, MAX_MINUTES_PER_DAY);
  let xMins = clampFiniteInt(raw.xMins, 0, MAX_MINUTES_PER_DAY);
  let redditMins = clampFiniteInt(raw.redditMins, 0, MAX_MINUTES_PER_DAY);

  const sum = reelsMins + shortsMins + tiktokMins + xMins + redditMins;
  if (sum > MAX_MINUTES_PER_DAY) {
    const scale = MAX_MINUTES_PER_DAY / sum;
    reelsMins = Math.floor(reelsMins * scale);
    shortsMins = Math.floor(shortsMins * scale);
    tiktokMins = Math.floor(tiktokMins * scale);
    xMins = Math.floor(xMins * scale);
    redditMins = Math.floor(redditMins * scale);
  }

  const dayKey =
    typeof raw.dayKey === "string" && DAY_KEY_RE.test(raw.dayKey) ? raw.dayKey : "2026-12-06";

  const cleanExcuse =
    typeof raw.excuse === "string"
      ? raw.excuse
          .replace(/[\r\n\t]+/g, " ")
          .trim()
          .slice(0, 100)
      : undefined;

  return {
    handle: sanitizeHandle(raw.handle),
    dayKey,
    mode: raw.mode === "reclaimed" ? "reclaimed" : "roast",
    basis: raw.basis === "16h_waking" ? "16h_waking" : "24h",
    reelsMins,
    shortsMins,
    tiktokMins,
    xMins,
    redditMins,
    reclaimedHours: clampFiniteInt(raw.reclaimedHours ?? 0, 0, 168),
    remainingLifeYears: clampFiniteInt(
      raw.remainingLifeYears ?? DEFAULT_REMAINING_LIFE_YEARS,
      1,
      100,
    ),
    ...(cleanExcuse ? { excuse: cleanExcuse } : {}),
  };
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(token: string): string | null {
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + "=".repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function createDemoReceiptInput(): ReceiptTokenInput {
  return {
    handle: "demo_scroller",
    dayKey: "2026-12-06",
    mode: "roast",
    basis: "24h",
    reelsMins: 55,
    shortsMins: 35,
    tiktokMins: 25,
    xMins: 20,
    redditMins: 15,
    reclaimedHours: 0,
    remainingLifeYears: DEFAULT_REMAINING_LIFE_YEARS,
  };
}

export function encodeReceiptToken(input: Partial<ReceiptTokenInput>): string {
  const safe = clampReceiptInput(input);
  const compact = {
    h: safe.handle,
    d: safe.dayKey,
    m: safe.mode === "reclaimed" ? 1 : 0,
    b: safe.basis === "16h_waking" ? 1 : 0,
    r: safe.reelsMins,
    s: safe.shortsMins,
    t: safe.tiktokMins,
    x: safe.xMins,
    rd: safe.redditMins,
    rec: safe.reclaimedHours ?? 0,
    y: safe.remainingLifeYears ?? DEFAULT_REMAINING_LIFE_YEARS,
    ...(safe.excuse ? { e: safe.excuse } : {}),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeReceiptToken(token: string): ReceiptTokenInput {
  if (!token || token === "demo") {
    return createDemoReceiptInput();
  }
  const jsonStr = fromBase64Url(token);
  if (!jsonStr) {
    return createDemoReceiptInput();
  }
  try {
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    if (typeof parsed !== "object" || parsed === null) {
      return createDemoReceiptInput();
    }
    return clampReceiptInput({
      handle: typeof parsed.h === "string" ? parsed.h : "scroller",
      dayKey: typeof parsed.d === "string" ? parsed.d : "2026-12-06",
      mode: parsed.m === 1 ? "reclaimed" : "roast",
      basis: parsed.b === 1 ? "16h_waking" : "24h",
      reelsMins: typeof parsed.r === "number" ? parsed.r : 0,
      shortsMins: typeof parsed.s === "number" ? parsed.s : 0,
      tiktokMins: typeof parsed.t === "number" ? parsed.t : 0,
      xMins: typeof parsed.x === "number" ? parsed.x : 0,
      redditMins: typeof parsed.rd === "number" ? parsed.rd : 0,
      reclaimedHours: typeof parsed.rec === "number" ? parsed.rec : 0,
      remainingLifeYears: typeof parsed.y === "number" ? parsed.y : DEFAULT_REMAINING_LIFE_YEARS,
      ...(typeof parsed.e === "string" ? { excuse: parsed.e } : {}),
    });
  } catch {
    return createDemoReceiptInput();
  }
}

export function tokenInputToReceiptData(input: ReceiptTokenInput): ReceiptData {
  const safe = clampReceiptInput(input);
  const apps = [
    { site: "instagram.com", label: "IG Reels", minutes: safe.reelsMins },
    { site: "youtube.com", label: "YT Shorts", minutes: safe.shortsMins },
    { site: "tiktok.com", label: "TikTok", minutes: safe.tiktokMins },
    { site: "x.com", label: "X / Twitter", minutes: safe.xMins },
    { site: "reddit.com", label: "Reddit", minutes: safe.redditMins },
  ]
    .filter((a) => a.minutes > 0)
    .map((a) => ({
      ...a,
      metres: estimateMetresFromMinutes(a.minutes),
    }));

  return buildReceiptData({
    handle: safe.handle,
    dayKey: safe.dayKey,
    apps,
    ...(safe.remainingLifeYears !== undefined
      ? { remainingLifeYears: safe.remainingLifeYears }
      : {}),
    ...(safe.excuse ? { topExcuse: safe.excuse } : {}),
    ...(safe.mode === "reclaimed" ? { reclaimedMinutes: (safe.reclaimedHours ?? 0) * 60 } : {}),
  });
}

export interface WhitelistedOgReceipt {
  handle: string;
  dayKey: DayKey;
  mode: ReceiptShareMode;
  basisLabel: string;
  rankTitle: string;
  totalMinutes: number;
  totalMetres: number;
  projectedYearsLost: number;
  reclaimedHours: number;
  apps: Array<{ label: string; minutes: number; metres: number }>;
}

/**
 * Strips free-text fields (excuses) and restricts handle/app fields strictly to
 * whitelisted safe values before rendering public edge OG images.
 */
export function toWhitelistedOgReceipt(token: string): WhitelistedOgReceipt {
  const decoded = decodeReceiptToken(token);
  const receipt = tokenInputToReceiptData(decoded);
  const projection = formatLifetimeProjection({
    dailyAverageMinutes: receipt.totalMinutes,
    remainingLifeYears: receipt.remainingLifeYears,
    basis: decoded.basis,
  });

  return {
    handle: sanitizeHandle(receipt.handle),
    dayKey: receipt.dayKey,
    mode: decoded.mode,
    basisLabel: projection.basisLabel,
    rankTitle: receipt.rank.title,
    totalMinutes: receipt.totalMinutes,
    totalMetres: receipt.totalMetres,
    projectedYearsLost: projection.years,
    reclaimedHours: decoded.reclaimedHours ?? 0,
    apps: receipt.apps.map((a) => ({
      label: a.label,
      minutes: a.minutes,
      metres: a.metres,
    })),
  };
}
