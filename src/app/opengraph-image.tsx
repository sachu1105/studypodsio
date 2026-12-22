import { ImageResponse } from "next/og";
import { defaultOgImage, features, siteConfig } from "@/lib/site";

export const alt = defaultOgImage.alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PRIMARY = "#007750";
const INK = "#111e19";
const MUTED = "#57645f";

/** Site-wide share card. Calm, like the site: light background, one accent, 1px borders. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#ffffff",
          color: INK,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 22,
              background: "linear-gradient(135deg, #02985f, #1d9999)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ width: 22, height: 22, borderRadius: 11, background: "#fff" }} />
            <div style={{ width: 22, height: 22, borderRadius: 11, background: "#fff", opacity: 0.6 }} />
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>{siteConfig.name}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 700, letterSpacing: -2, lineHeight: 1.1, maxWidth: 960 }}>
            Kerala High Court Assistant exam prep
          </div>
          <div style={{ fontSize: 32, color: MUTED, maxWidth: 900, lineHeight: 1.4 }}>
            {features.studyNotes
              ? "A clear guide to every topic, quick practice, and previous year papers to attempt in full. Made for your phone."
              : "Previous year papers to attempt in full, with answers, plus daily Kerala current affairs. Made for your phone."}
          </div>
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {(features.studyNotes
            ? ["Topic guides", "Quick checks", "Previous papers", "Progress tracking"]
            : ["Previous papers", "Topic analysis", "Current affairs", "Progress tracking"]
          ).map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                fontSize: 26,
                padding: "10px 22px",
                borderRadius: 999,
                border: "1px solid #bfe9d4",
                background: "#ddf9eb",
                color: PRIMARY,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
