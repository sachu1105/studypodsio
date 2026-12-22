import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon: the logo mark, full bleed (iOS rounds the corners itself). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #02985f, #1d9999)" }}>
        <div style={{ display: "flex", gap: 6 }}>
          <div style={{ width: 54, height: 54, borderRadius: 27, background: "#ffffff" }} />
          <div style={{ width: 54, height: 54, borderRadius: 27, background: "#ffffff", opacity: 0.6, marginLeft: -6 }} />
        </div>
      </div>
    ),
    size,
  );
}
