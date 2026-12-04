import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Learning Allied Skills — Interactive Coding & AI Building Labs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function SkillsOpenGraphImage() {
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
          background: "linear-gradient(135deg, #04060a 0%, #0b1324 55%, #0c1f3f 100%)",
          color: "#ffffff",
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            fontSize: "22px",
            fontWeight: 700,
            color: "#60a5fa",
          }}
        >
          <span>LEARNING ALLIED SKILLS · Interactive Learning &amp; Creation</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "980px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
            }}
          >
            Practice Real Skills. Build Real Projects With an AI Mentor.
          </div>
          <div style={{ fontSize: "27px", lineHeight: 1.4, color: "#cbd5e1" }}>
            Live browser Python, HTML/CSS/JS, AI Engineering, Data Science, Cybersecurity, UI/UX, and 11 global skill tracks.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "20px",
            color: "#e2e8f0",
          }}
        >
          {["Code Studio", "Live Preview", "Python Wasm", "AI Socratic Mentor"].map((tag) => (
            <div
              key={tag}
              style={{
                padding: "10px 18px",
                borderRadius: "999px",
                background: "rgba(59, 130, 246, 0.18)",
                border: "1px solid rgba(96, 165, 250, 0.4)",
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
