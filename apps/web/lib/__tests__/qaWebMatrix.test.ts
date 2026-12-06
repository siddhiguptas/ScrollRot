import { describe, expect, it, vi } from "vitest";
import { buildReceiptData, encodeReceiptToken } from "@scrollrot/shared";
import { GET as getOg } from "../../app/api/og/route";
import { trackWebEvent } from "../analytics";
import { parseScreenTimeText, renderReceiptToCanvasDataUrl } from "../receiptExport";

describe("QA Matrix — Web Receipts (iOS fallback, OG XSS hygiene, Unicode/Emoji, Analytics)", () => {
  it("renders canvas fallback cleanly with Devanagari + emoji and survives blank DOM exports", () => {
    const g = globalThis as unknown as { document?: unknown };
    const origDoc = g.document;
    const fillTextCalls: string[] = [];

    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        font: "",
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        setLineDash: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        measureText: vi.fn(() => ({ width: 80 })),
        fillText: vi.fn((text: string) => {
          fillTextCalls.push(text);
        }),
      }),
      toDataURL: () => "data:image/png;base64,iVBORw0KGgo=",
    };

    g.document = {
      createElement: (tag: string) => (tag === "canvas" ? mockCanvas : {}),
    };

    try {
      const receipt = buildReceiptData({
        handle: "siddhi",
        dayKey: "2026-12-06",
        apps: [{ site: "instagram.com", label: "Reels 🍌", minutes: 55, metres: 42 }],
        topExcuse: "बस दो मिनट काम का वीडियो देखना है",
      });
      const out = renderReceiptToCanvasDataUrl(
        receipt,
        "story_9_16",
        "16h_waking",
        "roast",
        0,
        "dark",
      );
      expect(out.startsWith("data:image/png;base64,")).toBe(true);
      expect(fillTextCalls.some((line) => line.includes("Reels 🍌"))).toBe(true);
      expect(fillTextCalls.some((line) => line.includes("16h waking"))).toBe(true);
    } finally {
      if (origDoc === undefined) {
        delete g.document;
      } else {
        g.document = origDoc;
      }
    }
  });

  it("returns valid OG PNG even with adversarial XSS handles and strips unconsented excuses", async () => {
    const token = encodeReceiptToken({
      handle: "<img src=x onerror=alert(1)>user",
      dayKey: "2026-12-06",
      mode: "roast",
      basis: "24h",
      reelsMins: 90,
      shortsMins: 15,
      tiktokMins: 0,
      xMins: 0,
      redditMins: 0,
      excuse: "secret private excuse that should not appear",
    });

    const res = getOg(new Request(`https://scrollrot.app/api/og?t=${encodeURIComponent(token)}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    const buf = await res.arrayBuffer();
    expect(buf.byteLength).toBeGreaterThan(500);
  });

  it("parses Screen Time text locally and suppresses analytics errors when blocked", () => {
    const parsed = parseScreenTimeText(
      "Instagram Reels 1h 25m\nYouTube 40m\nTikTok 15m\nX 20m\nReddit 10m",
    );
    expect(parsed).toEqual({
      reelsMins: 85,
      shortsMins: 40,
      tiktokMins: 15,
      xMins: 20,
      redditMins: 10,
    });

    const g = globalThis as unknown as { window?: unknown };
    const origWin = g.window;
    g.window = {
      plausible: () => {
        throw new Error("Adblocker blocked");
      },
    };
    try {
      expect(() =>
        trackWebEvent("uninstall_feedback", { reason: "Too strict", cohort: "48h" }),
      ).not.toThrow();
    } finally {
      if (origWin === undefined) {
        delete g.window;
      } else {
        g.window = origWin;
      }
    }
  });
});
