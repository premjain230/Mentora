import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Learning Allied — Learn, Research & Build Practical Skills With AI";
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
          background: "linear-gradient(135deg, #05070c 0%, #0a0f1c 55%, #071329 100%)",
          color: "#ffffff",
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            fontSize: "24px",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: "#93c5fd",
          }}
        >
          <div
            style={{
              width: "14px",
              height: "14px",
              borderRadius: "999px",
              background: "#3b82f6",
            }}
          />
          <span>LEARNING ALLIED · learningallied.world</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
            }}
          >
            Learn Anything. Build Anything. Master Skills With AI.
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#cbd5e1",
            }}
          >
            Interactive coding environments, AI Socratic mentoring, deep research, and structured planning in one platform.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.14)",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#94a3b8",
          }}
        >
          <span>Skills · Research · Planning · Chat · Library</span>
          <span style={{ color: "#60a5fa", fontWeight: 600 }}>Free to start · Global</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
