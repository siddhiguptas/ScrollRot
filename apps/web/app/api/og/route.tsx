import { ImageResponse } from "next/og";
import { toWhitelistedOgReceipt } from "@scrollrot/shared";

export const runtime = "edge";

export function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("t") ?? "demo";
  const data = toWhitelistedOgReceipt(token);

  const isReclaimed = data.mode === "reclaimed";

  return new ImageResponse(
    <div
      style={{
        width: "1200px",
        height: "630px",
        backgroundColor: "#111111",
        color: "#FAF9F6",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "56px",
        fontFamily: "monospace",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "540px",
          gap: "16px",
        }}
      >
        <div style={{ fontSize: "20px", color: "#A1A1AA", letterSpacing: "2px" }}>
          SCROLLROT.APP · #MYSCROLLRECEIPT
        </div>
        <div style={{ fontSize: "52px", fontWeight: 700, lineHeight: 1.1 }}>
          {isReclaimed
            ? `Reclaimed ${data.reclaimedHours}h this week.`
            : `${data.totalMinutes} mins scrolled.`}
        </div>
        <div
          style={{
            fontSize: "28px",
            color: isReclaimed ? "#4ADE80" : "#FF6B63",
            fontWeight: 700,
          }}
        >
          {isReclaimed
            ? "Focus streak intact"
            : `~${data.totalMetres}m · If this continues: ~${data.projectedYearsLost}y (${data.basisLabel})`}
        </div>
        <div style={{ fontSize: "22px", color: "#D4D4D8" }}>{`Rank: ${data.rankTitle}`}</div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "460px",
          backgroundColor: "#FAF9F6",
          color: "#111111",
          border: "4px solid #FAF9F6",
          padding: "32px",
          gap: "14px",
        }}
      >
        <div
          style={{ fontSize: "16px", color: "#52525B" }}
        >{`THERMAL RECEIPT · ${data.dayKey}`}</div>
        <div style={{ fontSize: "30px", fontWeight: 700 }}>{`@${data.handle}`}</div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            borderTop: "2px dashed #71717A",
            borderBottom: "2px dashed #71717A",
            paddingTop: "14px",
            paddingBottom: "14px",
            gap: "8px",
            fontSize: "20px",
          }}
        >
          {(data.apps.length > 0
            ? data.apps.slice(0, 4)
            : [{ label: "Clean day", minutes: 0, metres: 0 }]
          ).map((app) => (
            <div
              key={app.label}
              style={{ display: "flex", justifyContent: "space-between", width: "100%" }}
            >
              <span>{app.label}</span>
              <span>{`${app.minutes}m (~${app.metres}m)`}</span>
            </div>
          ))}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "22px",
            fontWeight: 700,
          }}
        >
          <span>TOTAL</span>
          <span>{`${data.totalMinutes} min`}</span>
        </div>
        <div style={{ fontSize: "15px", color: "#3F3F46" }}>scrollrot.app — Break the loop</div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
