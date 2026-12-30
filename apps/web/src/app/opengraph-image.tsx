import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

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
          backgroundColor: "#111214",
          color: "#F4F4F0",
          padding: "64px 72px",
          fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
          borderTop: "10px solid #E07A2B",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "9px",
                backgroundColor: "#1A1D23",
                border: "2px solid #E07A2B",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  width: "12px",
                  height: "12px",
                  borderRadius: "999px",
                  backgroundColor: "#E07A2B",
                }}
              />
            </div>
            <span
              style={{
                fontSize: "28px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#F4F4F0",
              }}
            >
              Basewalk
            </span>
          </div>

          <div
            style={{
              fontSize: "19px",
              fontWeight: 600,
              color: "#EA8A3E",
              backgroundColor: "rgba(224, 122, 43, 0.14)",
              border: "1px solid rgba(224, 122, 43, 0.35)",
              padding: "10px 20px",
              borderRadius: "999px",
            }}
          >
            Open-Core AI Codebase Explainer
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            backgroundColor: "#1A1D23",
            border: "1px solid #262A33",
            borderRadius: "20px",
            padding: "40px 44px",
          }}
        >
          <div
            style={{
              fontSize: "54px",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              lineHeight: 1.12,
              color: "#F4F4F0",
            }}
          >
            Understand any GitHub repo in 5 minutes.
          </div>
          <div
            style={{
              fontSize: "23px",
              lineHeight: 1.45,
              color: "#B4B7BE",
              maxWidth: "940px",
            }}
          >
            Mental model, interactive architecture graph, verified line
            citations, Git history eras, and one-click ONBOARDING.md export.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #262A33",
            paddingTop: "24px",
            fontSize: "19px",
            color: "#9498A3",
          }}
        >
          <span>Beginner · Developer · Founder · English & Arabic</span>
          <span style={{ color: "#EA8A3E", fontWeight: 600 }}>
            Zero-hallucination citations
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
