import type { RotStage } from "@scrollrot/shared";
import { browser } from "wxt/browser";

export interface ToolbarIconPalette {
  ringColor: string;
  bananaColor: string;
  badgeColor: string;
  badgeText: string;
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = Number.parseInt(hexA.slice(1), 16);
  const b = Number.parseInt(hexB.slice(1), 16);
  const r = lerpChannel((a >> 16) & 255, (b >> 16) & 255, t);
  const g = lerpChannel((a >> 8) & 255, (b >> 8) & 255, t);
  const bl = lerpChannel(a & 255, b & 255, t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/**
 * Computes decaying toolbar icon colors from vibrant green/yellow -> muted grey -> rotten red.
 */
export function computeToolbarIconPalette(rotPercent: number, stage: RotStage): ToolbarIconPalette {
  const pct = Math.max(0, Math.round(rotPercent));
  const badgeText = pct > 0 ? `${Math.min(999, pct)}%` : "";

  if (stage === "fresh") {
    const t = Math.min(1, pct / 60);
    return {
      ringColor: lerpHex("#22C55E", "#84CC16", t),
      bananaColor: lerpHex("#FACC15", "#EAB308", t),
      badgeColor: "#16A34A",
      badgeText,
    };
  }
  if (stage === "wilting") {
    const t = (pct - 60) / 25;
    return {
      ringColor: lerpHex("#84CC16", "#71717A", t),
      bananaColor: lerpHex("#EAB308", "#A1A1AA", t),
      badgeColor: "#CA8A04",
      badgeText,
    };
  }
  if (stage === "brown") {
    return {
      ringColor: "#78350F",
      bananaColor: "#A16207",
      badgeColor: "#EA580C",
      badgeText,
    };
  }
  return {
    ringColor: "#52525B",
    bananaColor: "#713F12",
    badgeColor: "#FF3B30",
    badgeText,
  };
}

function drawBadgeImageData(size: number, palette: ToolbarIconPalette): ImageData | null {
  if (typeof OffscreenCanvas === "undefined") {
    return null;
  }
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const center = size / 2;
  const radius = size * 0.44;

  ctx.clearRect(0, 0, size, size);

  // Background pill circle
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#111111";
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, size * 0.12);
  ctx.strokeStyle = palette.ringColor;
  ctx.stroke();

  // Simplified curved Rotty banana arc in center
  ctx.beginPath();
  ctx.arc(center * 0.9, center * 0.9, size * 0.24, 0.25 * Math.PI, 1.35 * Math.PI);
  ctx.lineWidth = Math.max(2, size * 0.18);
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.bananaColor;
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

export async function updateAmbientToolbarIcon(rotPercent: number, stage: RotStage): Promise<void> {
  const palette = computeToolbarIconPalette(rotPercent, stage);
  try {
    await browser.action.setBadgeBackgroundColor({ color: palette.badgeColor });
    await browser.action.setBadgeText({ text: palette.badgeText });

    const img16 = drawBadgeImageData(16, palette);
    const img32 = drawBadgeImageData(32, palette);
    if (img16 && img32) {
      await browser.action.setIcon({
        imageData: {
          16: img16,
          32: img32,
        },
      });
    }
  } catch {
    // Some test/browser environments disallow dynamic setIcon; ignore safely.
  }
}
