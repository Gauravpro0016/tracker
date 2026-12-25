import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "FocusDesk — Focus Better, Achieve Better | Study OS & AI Coach";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #050507 0%, #0b0d14 55%, #070b12 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "14px",
              background: "#ffffff",
              color: "#000000",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 900,
              fontSize: "22px",
            }}
          >
            FD
          </div>
          <span style={{ fontSize: "26px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            FocusDesk
          </span>
          <span
            style={{
              fontSize: "14px",
              padding: "6px 14px",
              borderRadius: "999px",
              background: "rgba(34,211,238,0.12)",
              color: "#67e8f9",
              border: "1px solid rgba(34,211,238,0.3)",
              marginLeft: "8px",
            }}
          >
            Study OS
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
            }}
          >
            Focus Better, Achieve Better.
          </div>
          <div style={{ fontSize: "26px", color: "#a3a3a3", lineHeight: 1.4 }}>
            Pomodoro &amp; Deep-Work Timer • Notion-Style Notes &amp; Flashcards • Answer Sheet PDF Grader • AI Study Coach
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "18px", color: "#d4d4d4" }}>
          <span style={{ padding: "8px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            100% Free Core
          </span>
          <span style={{ padding: "8px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            Guest Mode &amp; Cloud Sync
          </span>
          <span style={{ padding: "8px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            Weekly Reports &amp; Streaks
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
