import osmtogeojson from "osmtogeojson";
import { overpass } from "./overpass.mjs";

// The ten official districts of Tbilisi (admin_level=10 relations in OSM).
export const DISTRICTS = [
  { slug: "gldani", name: "Gldani", osmId: 13438812 },
  { slug: "nadzaladevi", name: "Nadzaladevi", osmId: 11300438 },
  { slug: "didube", name: "Didube", osmId: 11300445 },
  { slug: "saburtalo", name: "Saburtalo", osmId: 11300446 },
  { slug: "vake", name: "Vake", osmId: 11300449 },
  { slug: "mtatsminda", name: "Mtatsminda", osmId: 13438811 },
  { slug: "chugureti", name: "Chugureti", osmId: 13438810 },
  { slug: "krtsanisi", name: "Krtsanisi", osmId: 13438809 },
  { slug: "isani", name: "Isani", osmId: 13438808 },
  { slug: "samgori", name: "Samgori", osmId: 11300436 },
];

// Returns each district with its polygons as GeoJSON coordinates (lon, lat).
export async function districtPolygons() {
  const raw = await overpass(
    `[out:json][timeout:120];rel(id:${DISTRICTS.map((d) => d.osmId).join(",")});(._;>;);out body;`,
    { label: "districts" },
  );
  const geo = osmtogeojson(raw);
  const byId = new Map(
    geo.features.filter((f) => f.id?.startsWith("relation/")).map((f) => [Number(f.id.split("/")[1]), f]),
  );
  return DISTRICTS.map((d) => {
    const f = byId.get(d.osmId);
    if (!f) throw new Error(`District relation ${d.osmId} (${d.name}) missing in OSM response`);
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    return { ...d, polys, tags: f.properties };
  });
}
