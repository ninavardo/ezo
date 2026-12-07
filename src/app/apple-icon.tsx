import { ImageResponse } from "next/og";
import { INK, PAPER, ogFonts } from "@/lib/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: PAPER,
          color: INK,
          fontFamily: "Serif",
          fontSize: 92,
          letterSpacing: -4,
          paddingBottom: 18,
        }}
      >
        ezo
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
