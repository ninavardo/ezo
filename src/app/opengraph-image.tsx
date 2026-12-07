import { ImageResponse } from "next/og";
import { INK, OG_SIZE, OgLabel, PAPER, ogFonts } from "@/lib/og";

export const alt = "ezo, a hand-drawn map of quiet places in Tbilisi";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 56,
          background: PAPER,
          color: INK,
          border: `1px solid ${INK}`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <OgLabel>Georgian for courtyard</OgLabel>
          <OgLabel>Tbilisi, 41.7151 N 44.8271 E</OgLabel>
        </div>
        <div style={{ display: "flex", justifyContent: "center", fontFamily: "Serif", fontSize: 300, lineHeight: 0.8 }}>
          ezo
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <OgLabel>A hand-drawn map of quiet places</OgLabel>
          <OgLabel>Ten districts</OgLabel>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
