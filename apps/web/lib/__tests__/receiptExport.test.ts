import { describe, expect, it } from "vitest";
import { encodeReceiptToken } from "@scrollrot/shared";
import { GET as getOg } from "../../app/api/og/route";
import { parseScreenTimeText } from "../receiptExport";

describe("parseScreenTimeText", () => {
  it("extracts minutes for Reels, Shorts, TikTok, X, and Reddit locally", () => {
    const parsed = parseScreenTimeText(
      ["Instagram 1h 12m", "YouTube 45m", "TikTok 30m", "X 1h 5m", "Reddit 22m"].join("\n"),
    );

    expect(parsed).toEqual({
      reelsMins: 72,
      shortsMins: 45,
      tiktokMins: 30,
      xMins: 65,
      redditMins: 22,
    });
  });
});

describe("/api/og edge route", () => {
  it("returns an image/png response with CDN cache headers", () => {
    const token = encodeReceiptToken({
      handle: "alex",
      dayKey: "2026-12-06",
      mode: "roast",
      basis: "24h",
      reelsMins: 50,
      shortsMins: 20,
      tiktokMins: 0,
      xMins: 10,
      redditMins: 0,
    });

    const res = getOg(new Request(`https://scrollrot.app/api/og?t=${token}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    expect(res.headers.get("cache-control")).toContain("s-maxage=86400");
  });
});
