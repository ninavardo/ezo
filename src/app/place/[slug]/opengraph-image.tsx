import { ImageResponse } from "next/og";
import { districtName, formatCoord, getPlace, places } from "@/lib/data";
import { INK, OG_SIZE, OgLabel, PAPER, ogFonts } from "@/lib/og";

export const alt = "A quiet place in Tbilisi, on ezo";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return places.map((p) => ({ slug: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const place = getPlace(slug);
  const name = place?.name ?? "ezo";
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
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", borderBottom: `1px solid ${INK}`, paddingBottom: 20 }}>
          <OgLabel>{place ? districtName(place.district) : "Tbilisi"}</OgLabel>
          <OgLabel>{place?.kind ?? ""}</OgLabel>
        </div>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: name.length > 26 ? 96 : 124, lineHeight: 0.95, maxWidth: 1000 }}>
          {name}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <OgLabel>
            {place ? `${formatCoord(place.coordinates.lat, "N", "S")}, ${formatCoord(place.coordinates.lon, "E", "W")}` : ""}
          </OgLabel>
          <div style={{ display: "flex", fontFamily: "Serif", fontStyle: "italic", fontSize: 64, lineHeight: 0.8 }}>ezo</div>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
