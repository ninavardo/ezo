import placesJson from "../../data/places.json";
import districtsJson from "../../data/districts.json";

export type Place = {
  slug: string;
  district: string;
  name: string;
  nameLocal: string;
  kind: string;
  story: string;
  howToFind: string;
  coordinates: { lat: number; lon: number };
  osm: { type: string; id: number; name: string };
  sourceUrl: string;
  sources: { label: string; url: string }[];
  verified: boolean;
  verifiedAt?: string | null;
};

export type District = {
  slug: string;
  name: string;
  nameKa: string;
  osmId: number;
  osmUrl: string;
  label: [number, number];
  bbox: [number, number, number, number];
  hatch: number;
  d: string;
};

export const viewBox = districtsJson.viewBox as [number, number, number, number];
const projection = districtsJson.projection;

export const allPlaces = placesJson as Place[];
export const districts = districtsJson.districts as District[];

/** Only verified places are ever shown. Others leave their district "coming soon". */
export const places = allPlaces.filter((p) => p.verified);

export function getPlace(slug: string) {
  return places.find((p) => p.slug === slug);
}

export function placeForDistrict(district: string) {
  return places.find((p) => p.district === district);
}

export function districtName(slug: string) {
  return districts.find((d) => d.slug === slug)?.name ?? slug;
}

/** Same projection as scripts/generate-map.mjs, so places land on the city map. */
export function projectToMap(lon: number, lat: number): [number, number] {
  const k = Math.cos((projection.lat0 * Math.PI) / 180);
  return [
    projection.originX + (lon - projection.lon0) * k * projection.scale,
    projection.originY + (projection.lat0 - lat) * projection.scale,
  ];
}

export type MapDistrict = {
  slug: string;
  name: string;
  d: string;
  bbox: [number, number, number, number];
  place: null | { slug: string; name: string; kind: string; at: [number, number] };
};

/** Compact data the interactive map needs on the client. */
export function mapDistricts(): MapDistrict[] {
  return districts.map((d) => {
    const p = placeForDistrict(d.slug);
    return {
      slug: d.slug,
      name: d.name,
      d: d.d,
      bbox: d.bbox,
      place: p
        ? { slug: p.slug, name: p.name, kind: p.kind, at: projectToMap(p.coordinates.lon, p.coordinates.lat) }
        : null,
    };
  });
}

export function formatCoord(n: number, pos: string, neg: string) {
  return `${Math.abs(n).toFixed(4)}° ${n >= 0 ? pos : neg}`;
}
