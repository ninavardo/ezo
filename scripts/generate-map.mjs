// Generates the hand-inked Tbilisi map from OpenStreetMap data.
// Output: public/map/tbilisi.svg and data/districts.json
// Usage: node scripts/generate-map.mjs   (EZO_REFRESH=1 to bypass the cache)
import { mkdir, writeFile } from "node:fs/promises";
import { overpass, osmUrl } from "./lib/overpass.mjs";
import { districtPolygons } from "./lib/districts.mjs";
import {
  INK, PAPER, rng, wobbler, projector, simplify, densify, toPath,
  polygonArea, labelPoint, bbox, pointInRings, lettering,
} from "./lib/ink.mjs";

const WIDTH = 1000;
const PAD = 24;

async function main() {
  console.log("1/4 district boundaries");
  const DISTRICTS = await districtPolygons();
  const lonlat = DISTRICTS.flatMap((d) => d.polys.flat(2));

  const lons = lonlat.map((c) => c[0]), lats = lonlat.map((c) => c[1]);
  const [minLon, maxLon, minLat, maxLat] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const lat0 = (minLat + maxLat) / 2;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const scale = (WIDTH - PAD * 2) / ((maxLon - minLon) * k);
  const HEIGHT = Math.round((maxLat - minLat) * scale + PAD * 2);
  const project = projector({ lat0: maxLat, lon0: minLon, scale, originX: PAD, originY: PAD });
  const bboxStr = `${minLat},${minLon},${maxLat},${maxLon}`;

  const wob = wobbler("tbilisi", 1.1, 0.045);
  const inkLine = (coords, tol, step = 6) => densify(simplify(coords.map(project), tol), step).map(wob);

  const districtOut = DISTRICTS.map((d, i) => {
    const rings = d.polys
      .map((poly) => poly.map((ring) => simplify(ring.map(project), 0.6)))
      .sort((a, b) => Math.abs(polygonArea(b[0])) - Math.abs(polygonArea(a[0])));
    const path = rings.map((poly) => poly.map((r) => toPath(r, { closed: true })).join("")).join("");
    const outline = rings.map((poly) => poly.map((r) => toPath(densify(r, 5).map(wob), { closed: true })).join("")).join("");
    return {
      slug: d.slug,
      name: d.name,
      nameKa: d.tags.name,
      osmId: d.osmId,
      osmUrl: osmUrl("relation", d.osmId),
      label: labelPoint(rings[0]).map((n) => Math.round(n * 10) / 10),
      bbox: bbox(rings[0][0]).map((n) => Math.round(n * 10) / 10),
      hatch: i,
      d: path,
      outline,
      rings: rings.flat(),
    };
  });

  console.log("2/4 roads");
  const roads = await overpass(
    `[out:json][timeout:180];way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street)(_link)?$"](${bboxStr});out geom;`,
    { label: "roads" },
  );

  console.log("3/4 rivers");
  const rivers = await overpass(
    `[out:json][timeout:120];way[waterway~"^(river|stream)$"](${bboxStr});out geom tags;`,
    { label: "rivers" },
  );

  console.log("4/4 drawing");
  const allRings = districtOut.flatMap((d) => d.rings);
  const inCity = (p) => pointInRings(p, allRings);
  const rand = rng("roads");

  // Roads grouped by weight and by grid cell, so the draw-in animation
  // can run in many places at once instead of along one huge path.
  const CLASS = (hw) => {
    const h = hw.replace("_link", "");
    if (["motorway", "trunk", "primary"].includes(h)) return "major";
    if (["secondary", "tertiary"].includes(h)) return "mid";
    return "minor";
  };
  const groups = new Map();
  const center = [WIDTH * 0.5, HEIGHT * 0.55];
  for (const w of roads.elements) {
    if (!w.geometry) continue;
    const cls = CLASS(w.tags.highway);
    const pts = w.geometry.map((g) => project([g.lon, g.lat]));
    const mid = pts[Math.floor(pts.length / 2)];
    if (!inCity(mid)) continue;
    const s = simplify(pts, cls === "minor" ? 0.45 : 0.3);
    let len = 0;
    for (let i = 1; i < s.length; i++) len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
    if (cls === "minor" && len < 2.5) continue;
    const line = densify(s, 6).map(wob);
    const cell = `${Math.floor(mid[0] / (WIDTH / 8))}-${Math.floor(mid[1] / (HEIGHT / 8))}`;
    // Three weight buckets per class give the irregular hand-inked line weight.
    const weight = Math.floor(rand() * 3);
    const key = `${cls}|${cell}|${weight}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ line, dist: Math.hypot(mid[0] - center[0], mid[1] - center[1]) });
  }

  const WIDTHS = { major: [1.05, 1.3, 1.6], mid: [0.6, 0.75, 0.9], minor: [0.28, 0.36, 0.45] };
  const order = { minor: 0, mid: 1, major: 2 };
  const roadPaths = [...groups.entries()]
    .sort((a, b) => order[a[0].split("|")[0]] - order[b[0].split("|")[0]])
    .map(([key, items]) => {
      const [cls, cell, weight] = key.split("|");
      items.sort((a, b) => a.dist - b.dist);
      const d = items.map((it) => toPath(it.line)).join("");
      return `<path class="road road-${cls}" data-cell="${cell}" stroke-width="${WIDTHS[cls][weight]}" d="${d}"/>`;
    });

  // Mtkvari as a bold double line; other rivers and streams as thin ink.
  const mtkvari = [];
  const streams = [];
  for (const w of rivers.elements) {
    if (!w.geometry) continue;
    const name = `${w.tags?.name ?? ""} ${w.tags?.["name:en"] ?? ""}`;
    const coords = w.geometry.map((g) => [g.lon, g.lat]);
    const pts = coords.map(project);
    if (!pts.some(inCity)) continue;
    if (/მტკვარი|Mtkvari|Kura/i.test(name)) mtkvari.push(coords);
    else if (w.tags?.waterway === "river") streams.push(coords);
  }
  const wob2 = wobbler("mtkvari-2", 1.6, 0.03);
  const riverMain = mtkvari.map((c) => toPath(inkLine(c, 0.3, 4))).join("");
  const riverEcho = mtkvari
    .map((c) => toPath(densify(simplify(c.map(project), 0.3), 4).map(wob2).map(([x, y]) => [x + 1.6, y + 1.2])))
    .join("");
  const streamPath = streams.map((c) => toPath(inkLine(c, 0.4))).join("");

  // Hatching: each district gets its own angle and density.
  const hatchDefs = districtOut
    .map((d, i) => {
      const r = rng(d.slug);
      const angle = Math.round(-60 + r() * 120);
      const gap = (5 + r() * 4).toFixed(1);
      return `<pattern id="hatch-${i}" patternUnits="userSpaceOnUse" width="${gap}" height="${gap}" patternTransform="rotate(${angle})"><line x1="0" y1="0" x2="0" y2="${gap}" stroke="${INK}" stroke-width="${(0.18 + r() * 0.14).toFixed(2)}"/></pattern>`;
    })
    .join("");

  const labels = districtOut
    .map((d) => {
      const l = lettering(d.name.toUpperCase(), { x: d.label[0], y: d.label[1], size: 9, tracking: 0.18, seed: d.slug });
      return `<path class="district-label" data-district="${d.slug}" transform="${l.transform}" d="${l.d}"/>`;
    })
    .join("");

  const title = lettering("TBILISI", { x: WIDTH - PAD - 4, y: HEIGHT - PAD - 6, size: 14, anchor: "end", tracking: 0.3 });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-labelledby="ezo-map-title">
<title id="ezo-map-title">Hand-inked map of Tbilisi and its ten districts. Data: OpenStreetMap contributors, ODbL.</title>
<defs>
<filter id="ink-wobble" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" xChannelSelector="R" yChannelSelector="G"/></filter>
${hatchDefs}
</defs>
<rect class="paper" width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>
<g class="districts">${districtOut
    .map((d) => `<path class="district" id="district-${d.slug}" data-district="${d.slug}" data-name="${d.name}" fill="url(#hatch-${d.hatch})" fill-opacity="0.55" d="${d.d}"><title>${d.name}</title></path>`)
    .join("")}</g>
<g class="ink" filter="url(#ink-wobble)" fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">
<g class="roads">${roadPaths.join("")}</g>
<g class="borders">${districtOut.map((d) => `<path class="border" data-district="${d.slug}" stroke-width="0.7" stroke-dasharray="3 2.2" d="${d.outline}"/>`).join("")}</g>
<g class="rivers"><path class="stream" stroke-width="0.9" d="${streamPath}"/><path class="river" stroke-width="3.4" d="${riverMain}"/><path class="river-echo" stroke-width="0.8" d="${riverEcho}"/></g>
</g>
<g class="labels" fill="${INK}" stroke="${PAPER}" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke">${labels}<path class="map-title" transform="${title.transform}" d="${title.d}"/></g>
</svg>`;

  await mkdir("public/map", { recursive: true });
  await mkdir("data", { recursive: true });
  await writeFile("public/map/tbilisi.svg", svg);
  await writeFile(
    "data/districts.json",
    JSON.stringify(
      {
        source: "OpenStreetMap contributors, ODbL. Generated by scripts/generate-map.mjs",
        viewBox: [0, 0, WIDTH, HEIGHT],
        projection: { lat0: maxLat, lon0: minLon, scale, originX: PAD, originY: PAD },
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        districts: districtOut.map(({ rings, outline, ...d }) => d),
      },
      null,
      1,
    ),
  );
  console.log(`done: ${roadPaths.length} road groups, svg ${(svg.length / 1024).toFixed(0)} KB, ${WIDTH}x${HEIGHT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
