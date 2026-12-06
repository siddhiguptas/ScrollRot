import { describe, expect, it } from "vitest";
import {
  clampReceiptInput,
  decodeReceiptToken,
  encodeReceiptToken,
  sanitizeHandle,
  toWhitelistedOgReceipt,
} from "../receiptToken.js";

describe("receiptToken encode/decode and clamping", () => {
  it("round-trips valid roast and reclaimed receipt payloads", () => {
    const token = encodeReceiptToken({
      handle: "siddhi_dev",
      dayKey: "2026-12-06",
      mode: "reclaimed",
      basis: "16h_waking",
      reelsMins: 40,
      shortsMins: 25,
      tiktokMins: 10,
      xMins: 15,
      redditMins: 5,
      reclaimedHours: 11,
      remainingLifeYears: 50,
      excuse: "checking one dm",
    });

    const decoded = decodeReceiptToken(token);
    expect(decoded.handle).toBe("siddhi_dev");
    expect(decoded.mode).toBe("reclaimed");
    expect(decoded.basis).toBe("16h_waking");
    expect(decoded.reelsMins).toBe(40);
    expect(decoded.reclaimedHours).toBe(11);
    expect(decoded.excuse).toBe("checking one dm");
  });

  it("clamps NaN, negative, 9999h, and >24h cumulative totals safely", () => {
    const clamped = clampReceiptInput({
      handle: "@bad<script>handle",
      dayKey: "invalid-date",
      reelsMins: Number.NaN,
      shortsMins: -50,
      tiktokMins: 9999 * 60,
      xMins: 900,
      redditMins: 900,
    });

    expect(clamped.handle).toBe("badscripthandle");
    expect(clamped.dayKey).toBe("2026-12-06");
    expect(clamped.reelsMins).toBe(0);
    expect(clamped.shortsMins).toBe(0);
    const total =
      clamped.reelsMins +
      clamped.shortsMins +
      clamped.tiktokMins +
      clamped.xMins +
      clamped.redditMins;
    expect(total).toBeLessThanOrEqual(1440);
  });

  it("handles malformed or corrupted tokens without throwing", () => {
    const fallback = decodeReceiptToken("!!!not-valid-base64!!!");
    expect(fallback.handle).toBe("demo_scroller");
    expect(fallback.reelsMins).toBeGreaterThan(0);
  });

  it("strips free-text excuses and sanitizes handles in whitelisted OG data", () => {
    const token = encodeReceiptToken({
      handle: "user<img src=x>very_long_handle_name",
      dayKey: "2026-12-06",
      mode: "roast",
      basis: "24h",
      reelsMins: 60,
      shortsMins: 30,
      tiktokMins: 0,
      xMins: 0,
      redditMins: 0,
      excuse: "arbitrary untrusted free text should never appear in OG",
    });

    const og = toWhitelistedOgReceipt(token);
    expect(og.handle).toBe(sanitizeHandle("user<img src=x>very_long_handle_name"));
    expect(og.handle.length).toBeLessThanOrEqual(20);
    expect(JSON.stringify(og)).not.toContain("arbitrary untrusted free text");
    expect(og.totalMinutes).toBe(90);
  });
});
