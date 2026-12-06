import { formatLifetimeProjection, type LifetimeBasis, type ReceiptData } from "@scrollrot/shared";
import { toPng } from "html-to-image";

export type ExportAspect = "story_9_16" | "card_16_9";

export interface ParsedScreenTimeMinutes {
  reelsMins: number;
  shortsMins: number;
  tiktokMins: number;
  xMins: number;
  redditMins: number;
}

function parseDurationToMinutes(fragment: string): number {
  const hrMatch = /(\d+)\s*h/i.exec(fragment);
  const minMatch = /(\d+)\s*m/i.exec(fragment);
  const hours = hrMatch ? Number.parseInt(hrMatch[1]!, 10) : 0;
  const mins = minMatch ? Number.parseInt(minMatch[1]!, 10) : 0;
  return Math.max(0, Math.min(1440, hours * 60 + mins));
}

/**
 * Parses pasted or locally extracted iOS/Android Screen Time summary lines
 * completely in-browser (no screenshot ever leaves the device).
 */
export function parseScreenTimeText(rawText: string): ParsedScreenTimeMinutes {
  const lines = rawText.split(/\r?\n/);
  const result: ParsedScreenTimeMinutes = {
    reelsMins: 0,
    shortsMins: 0,
    tiktokMins: 0,
    xMins: 0,
    redditMins: 0,
  };

  for (const line of lines) {
    const lower = line.toLowerCase();
    const mins = parseDurationToMinutes(line);
    if (mins <= 0) continue;

    if (lower.includes("instagram") || lower.includes("reels")) {
      result.reelsMins = mins;
    } else if (lower.includes("youtube") || lower.includes("shorts")) {
      result.shortsMins = mins;
    } else if (lower.includes("tiktok")) {
      result.tiktokMins = mins;
    } else if (lower.includes("twitter") || /\bx\b/.test(lower)) {
      result.xMins = mins;
    } else if (lower.includes("reddit")) {
      result.redditMins = mins;
    }
  }

  return result;
}

/**
 * Deterministic <canvas> fallback renderer for iOS Safari or environments where
 * html-to-image returns an empty or clipped image.
 */
export function renderReceiptToCanvasDataUrl(
  receipt: ReceiptData,
  aspect: ExportAspect,
  basis: LifetimeBasis,
  mode: "roast" | "reclaimed",
  reclaimedHours: number,
  variant: "dark" | "paper",
): string {
  const width = aspect === "story_9_16" ? 1080 : 1200;
  const height = aspect === "story_9_16" ? 1920 : 675;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return "";
  }

  const bg = variant === "dark" ? "#111111" : "#FAF9F6";
  const cardBg = variant === "dark" ? "#18181B" : "#FAF9F6";
  const ink = variant === "dark" ? "#FAF9F6" : "#111111";
  const muted = variant === "dark" ? "#D4D4D8" : "#3F3F46";
  const accent = variant === "dark" ? "#FF6B63" : "#C81E1E";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const cardW = aspect === "story_9_16" ? 840 : 960;
  const cardH = aspect === "story_9_16" ? 1420 : 540;
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;

  ctx.fillStyle = "#000000";
  ctx.fillRect(cardX + 12, cardY + 12, cardW, cardH);

  ctx.fillStyle = cardBg;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.lineWidth = 4;
  ctx.strokeStyle = ink;
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  const padX = cardX + 48;
  let y = cardY + 64;

  ctx.fillStyle = muted;
  ctx.font = "bold 22px monospace";
  ctx.fillText(
    mode === "reclaimed"
      ? `RECLAIMED RECEIPT · ${receipt.dayKey}`
      : `THERMAL RECEIPT · ${receipt.dayKey}`,
    padX,
    y,
  );
  y += 48;

  ctx.fillStyle = ink;
  ctx.font = "bold 40px monospace";
  ctx.fillText(`@${receipt.handle}`, padX, y);
  y += 42;

  ctx.font = "bold 26px monospace";
  ctx.fillText(`${receipt.rank.badge} ${receipt.rank.title}`, padX, y);
  y += 44;

  ctx.strokeStyle = muted;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(cardX + cardW - 48, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 44;

  ctx.font = "24px monospace";
  const list =
    receipt.apps.length > 0 ? receipt.apps : [{ label: "Clean day", minutes: 0, metres: 0 }];
  for (const app of list.slice(0, 5)) {
    ctx.fillStyle = ink;
    ctx.fillText(app.label, padX, y);
    const val = `${app.minutes}m · ~${app.metres}m`;
    const metrics = ctx.measureText(val);
    ctx.fillText(val, cardX + cardW - 48 - metrics.width, y);
    y += 38;
  }

  y += 12;
  ctx.fillStyle = ink;
  ctx.font = "bold 32px monospace";
  ctx.fillText(`TOTAL: ${receipt.totalMinutes} min · ~${receipt.totalMetres}m`, padX, y);
  y += 44;

  const projection = formatLifetimeProjection({
    dailyAverageMinutes: receipt.totalMinutes,
    remainingLifeYears: receipt.remainingLifeYears,
    basis,
  });

  ctx.fillStyle = mode === "reclaimed" ? "#22C55E" : accent;
  ctx.font = "bold 22px monospace";
  ctx.fillText(
    mode === "reclaimed" ? `Reclaimed ${reclaimedHours}h this week` : projection.headline,
    padX,
    y,
  );

  ctx.fillStyle = muted;
  ctx.font = "20px monospace";
  ctx.fillText("scrollrot.app — Break the loop   #MyScrollReceipt", padX, cardY + cardH - 36);

  return canvas.toDataURL("image/png");
}

/**
 * Exports a DOM receipt card to PNG using html-to-image with iOS Safari double-render
 * warm-up and deterministic <canvas> fallback if font/SVG serialization fails or blanks.
 */
export async function exportReceiptPng(options: {
  node: HTMLElement | null;
  receipt: ReceiptData;
  aspect: ExportAspect;
  basis: LifetimeBasis;
  mode: "roast" | "reclaimed";
  reclaimedHours: number;
  variant: "dark" | "paper";
}): Promise<string> {
  try {
    await document.fonts?.ready;
  } catch {
    // Continue if fonts API is unsupported
  }

  if (options.node) {
    try {
      const pixelRatio = options.aspect === "story_9_16" ? 3 : 2;
      // Double-render mitigates iOS Safari's known first-paint blank canvas bug
      await toPng(options.node, { cacheBust: true, pixelRatio });
      const dataUrl = await toPng(options.node, { cacheBust: true, pixelRatio });
      if (dataUrl.startsWith("data:image/png") && dataUrl.length > 5000) {
        return dataUrl;
      }
    } catch {
      // Fall back to deterministic 2D canvas rendering
    }
  }

  return renderReceiptToCanvasDataUrl(
    options.receipt,
    options.aspect,
    options.basis,
    options.mode,
    options.reclaimedHours,
    options.variant,
  );
}
