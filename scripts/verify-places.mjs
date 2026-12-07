// Confirms every place in data/places.json against live OpenStreetMap data.
// A place is verified only if all checks pass:
//   1. the OSM element exists and its name tag matches exactly
//   2. its centre is within 150 m of the stored coordinates
//   3. it lies inside the boundary of the district it is listed under
//   4. every source link responds
// Output: data/places.json (verified flags) and data/verification.json (report)
// Usage: node scripts/verify-places.mjs
import { readFile, writeFile } from "node:fs/promises";
import { overpass } from "./lib/overpass.mjs";
import { districtPolygons } from "./lib/districts.mjs";
import { pointInRings } from "./lib/ink.mjs";

const places = JSON.parse(await readFile("data/places.json", "utf8"));
const districts = await districtPolygons();

const ids = places.map((p) => `${p.osm.type}(${p.osm.id});`).join("");
// Always fetch fresh: verification must reflect the current state of OSM.
const live = await overpass(`[out:json][timeout:60];(${ids});out center tags;`, { label: "verify", refresh: true });
const byKey = new Map(live.elements.map((e) => [`${e.type}/${e.id}`, e]));

const metres = (a, b) => {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

async function reachable(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "ezo-map-generator/0.1 (source link check)" },
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) return true;
      if (res.status === 404) return false;
    } catch {}
    await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
  }
  return false;
}

const report = [];
for (const p of places) {
  const el = byKey.get(`${p.osm.type}/${p.osm.id}`);
  const checks = {};
  checks.exists = Boolean(el);
  checks.nameMatches = el?.tags?.name === p.osm.name;
  const centre = el ? { lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon } : null;
  checks.distanceMetres = centre ? Math.round(metres(centre, p.coordinates)) : null;
  checks.nearStoredCoordinates = centre ? checks.distanceMetres <= 150 : false;
  const district = districts.find((d) => d.slug === p.district);
  const inside = district?.polys.some((poly) => pointInRings([p.coordinates.lon, p.coordinates.lat], poly));
  checks.insideDistrict = Boolean(inside);
  if (!inside) {
    checks.actualDistrict = districts.find((d) => d.polys.some((poly) => pointInRings([p.coordinates.lon, p.coordinates.lat], poly)))?.slug ?? null;
  }
  checks.sourcesReachable = true;
  for (const s of p.sources) {
    if (!(await reachable(s.url))) {
      checks.sourcesReachable = false;
      checks.unreachable = [...(checks.unreachable ?? []), s.url];
    }
  }
  const ok = checks.exists && checks.nameMatches && checks.nearStoredCoordinates && checks.insideDistrict && checks.sourcesReachable;
  p.verified = ok;
  p.verifiedAt = ok ? new Date().toISOString().slice(0, 10) : null;
  report.push({ slug: p.slug, district: p.district, verified: ok, osm: `${p.osm.type}/${p.osm.id}`, osmName: el?.tags?.name ?? null, checks });
  console.log(`${ok ? "ok  " : "FAIL"} ${p.district.padEnd(12)} ${p.name}  ${JSON.stringify(checks)}`);
}

await writeFile("data/places.json", JSON.stringify(places, null, 2) + "\n");
await writeFile(
  "data/verification.json",
  JSON.stringify({ checkedAt: new Date().toISOString(), source: "OpenStreetMap via Overpass API", results: report }, null, 2) + "\n",
);
const failed = report.filter((r) => !r.verified);
console.log(`\n${report.length - failed.length}/${report.length} verified`);
if (failed.length) console.log("Unverified places are shown as coming soon on the site.");
