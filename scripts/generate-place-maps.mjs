// Draws one hand-inked plan map per place from real OpenStreetMap data.
// Output: public/places/<slug>.svg
// Usage: node scripts/generate-place-maps.mjs [slug]   (EZO_REFRESH=1 to bypass the cache)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { overpass } from "./lib/overpass.mjs";
import {
  INK, PAPER, rng, wobbler, simplify, densify, toPath, polygonArea, centroid, bbox,
  pointInRings, hatch, dominantAngle, scribble, lettering, englishName,
} from "./lib/ink.mjs";

const SIZE = 800;
const MARGIN = 28;
const INNER = SIZE - MARGIN * 2;

const places = JSON.parse(await readFile("data/places.json", "utf8"));
const only = process.argv[2];

// Road corridor width in metres, by OSM highway class.
const ROAD_WIDTH = {
  motorway: 22, trunk: 20, primary: 17, secondary: 14, tertiary: 12,
  residential: 8.5, unclassified: 8, living_street: 6.5, service: 5, pedestrian: 7,
};
const roadWidth = (hw) => ROAD_WIDTH[hw?.replace("_link", "")] ?? 0;

// Joins open member ways of a multipolygon into closed rings.
function joinRings(lines) {
  const rings = [];
  const pool = lines.map((l) => [...l]);
  while (pool.length) {
    let ring = pool.shift();
    let guard = 0;
    while (!same(ring[0], ring[ring.length - 1]) && guard++ < 500) {
      const end = ring[ring.length - 1];
      const i = pool.findIndex((l) => same(l[0], end) || same(l[l.length - 1], end));
      if (i < 0) break;
      const next = pool.splice(i, 1)[0];
      ring = ring.concat(same(next[0], end) ? next.slice(1) : next.reverse().slice(1));
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}
const same = (a, b) => a && b && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

// Sutherland-Hodgman clip of a ring to the frame (plus a small bleed).
function clipRing(ring, pad = 8) {
  const lo = MARGIN - pad, hi = SIZE - MARGIN + pad;
  const edges = [
    (p) => p[0] >= lo, (p) => p[0] <= hi, (p) => p[1] >= lo, (p) => p[1] <= hi,
  ];
  const cross = [
    (a, b) => [lo, a[1] + ((b[1] - a[1]) * (lo - a[0])) / (b[0] - a[0])],
    (a, b) => [hi, a[1] + ((b[1] - a[1]) * (hi - a[0])) / (b[0] - a[0])],
    (a, b) => [a[0] + ((b[0] - a[0]) * (lo - a[1])) / (b[1] - a[1]), lo],
    (a, b) => [a[0] + ((b[0] - a[0]) * (hi - a[1])) / (b[1] - a[1]), hi],
  ];
  let out = ring;
  for (let e = 0; e < 4 && out.length; e++) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i], prev = input[(i + input.length - 1) % input.length];
      const inCur = edges[e](cur), inPrev = edges[e](prev);
      if (inCur) {
        if (!inPrev) out.push(cross[e](prev, cur));
        out.push(cur);
      } else if (inPrev) out.push(cross[e](prev, cur));
    }
  }
  return out;
}

function areasOf(el, project, clip = true) {
  let polys = [];
  if (el.type === "way" && el.geometry) {
    const ring = el.geometry.map((g) => project([g.lon, g.lat]));
    if (same(ring[0], ring[ring.length - 1]) || ring.length > 3) polys = [[ring]];
  } else if (el.type === "relation" && el.members) {
    const outer = el.members.filter((m) => m.role !== "inner" && m.geometry).map((m) => m.geometry.map((g) => project([g.lon, g.lat])));
    const inner = el.members.filter((m) => m.role === "inner" && m.geometry).map((m) => m.geometry.map((g) => project([g.lon, g.lat])));
    const innerRings = joinRings(inner);
    polys = joinRings(outer).map((r) => [r, ...innerRings.filter((h) => pointInRings(h[0], [r]))]);
  }
  if (!clip) return polys;
  return polys
    .map((rings) => rings.map((r) => clipRing(r)).filter((r) => r.length > 2))
    .filter((rings) => rings.length && rings[0].length > 2);
}

// Splits a polyline into the runs that fall near the frame, so long roads
// do not carry kilometres of invisible geometry.
function clipRuns(points, pad) {
  const inside = ([x, y]) => x > MARGIN - pad && x < SIZE - MARGIN + pad && y > MARGIN - pad && y < SIZE - MARGIN + pad;
  const runs = [];
  let run = [];
  points.forEach((p, i) => {
    const keep = inside(p) || (i > 0 && inside(points[i - 1])) || (i < points.length - 1 && inside(points[i + 1]));
    if (keep) run.push(p);
    else if (run.length) { if (run.length > 1) runs.push(run); run = []; }
  });
  if (run.length > 1) runs.push(run);
  return runs;
}

function intersectsFrame(points, pad = 0) {
  const [x0, y0, x1, y1] = bbox(points);
  return x1 > MARGIN - pad && x0 < SIZE - MARGIN + pad && y1 > MARGIN - pad && y0 < SIZE - MARGIN + pad;
}

async function drawPlace(place) {
  console.log(`\n${place.slug}`);
  const { lat, lon } = place.coordinates;

  // First pass: the target geometry decides how far to zoom out.
  const targetRaw = await overpass(`[out:json][timeout:60];${place.osm.type}(${place.osm.id});out geom;`, { label: `target-${place.slug}` });
  const kLat = 110540, kLon = 111320 * Math.cos((lat * Math.PI) / 180);
  const metresOf = ([lo, la]) => [(lo - lon) * kLon, (lat - la) * kLat];
  const targetMetres = targetRaw.elements.flatMap((el) => areasOf(el, metresOf, false)).flat(2);
  const tb = targetMetres.length ? bbox(targetMetres) : [-20, -20, 20, 20];
  const extent = Math.max(tb[2] - tb[0], tb[3] - tb[1]);
  const radius = Math.max(150, Math.min(700, extent * 0.95));
  const scale = INNER / 2 / radius;
  const wob = wobbler(place.slug, 0.9, 0.03);
  const project = ([lo, la]) => {
    const [mx, my] = metresOf([lo, la]);
    return [SIZE / 2 + mx * scale, SIZE / 2 + my * scale];
  };

  const dLat = (radius * 1.25) / kLat, dLon = (radius * 1.25) / kLon;
  const bb = `${lat - dLat},${lon - dLon},${lat + dLat},${lon + dLon}`;
  const data = await overpass(
    `[out:json][timeout:120];(
      way[building](${bb});relation[building](${bb});
      way[highway](${bb});
      node[natural=tree](${bb});way[natural=tree_row](${bb});
      way[leisure~"^(park|garden|playground)$"](${bb});relation[leisure~"^(park|garden)$"](${bb});
      way[landuse~"^(grass|forest|cemetery|meadow|recreation_ground|village_green|orchard|vineyard)$"](${bb});
      way[natural~"^(wood|scrub|water|grassland|wetland)$"](${bb});relation[natural~"^(water|wood)$"](${bb});
      way[amenity=grave_yard](${bb});
      way[waterway](${bb});
    );out geom;`,
    { label: `place-${place.slug}` },
  );

  const rand = rng(place.slug);
  const out = { water: [], green: [], grass: [], cemetery: [], casing: {}, fill: {}, paths: [], buildings: [], trees: [], labels: [] };
  const targetKey = `${place.osm.type}/${place.osm.id}`;
  const targetAreas = targetRaw.elements.flatMap((el) => areasOf(el, project));
  const ink = (pts, step = 5) => densify(pts, step).map(wob);

  for (const el of data.elements) {
    const t = el.tags ?? {};
    // A target building gets its own cross hatching below; a target park or
    // lake keeps its normal texture and only gains the heavy outline.
    if (`${el.type}/${el.id}` === targetKey && t.building) continue;

    if (t.building) {
      for (const rings of areasOf(el, project)) {
        if (!intersectsFrame(rings[0], 20)) continue;
        const area = Math.abs(polygonArea(rings[0]));
        if (area < 12) continue;
        const base = dominantAngle(rings[0]);
        const angle = base + (rand() < 0.35 ? Math.PI / 2 : 0);
        const spacing = 2.1 + rand() * 1.1;
        const lines = hatch(rings, angle, spacing, { inset: 0.6, jitter: 0.25, rand });
        out.buildings.push({
          outline: rings.map((r) => toPath(ink(simplify(r, 0.4), 6), { closed: true })).join(""),
          hatch: lines.map((seg) => toPath(seg.map(wob))).join(""),
          w: (1.3 + rand() * 0.8).toFixed(2),
          hw: (0.45 + rand() * 0.3).toFixed(2),
        });
      }
      continue;
    }

    if (el.type === "way" && t.highway && el.geometry) {
      const pts = el.geometry.map((g) => project([g.lon, g.lat]));
      if (!intersectsFrame(pts, 40)) continue;
      const w = roadWidth(t.highway) * scale;
      const line = clipRuns(densify(pts, 30), 60).map((run) => toPath(ink(simplify(run, 0.4), 6))).join("");
      if (w > 0 && t.area !== "yes") {
        const key = w.toFixed(1);
        (out.casing[key] ??= []).push(line);
        (out.fill[key] ??= []).push(line);
        const name = englishName(t);
        if (name) out.labels.push({ name, pts, w });
      } else if (/footway|path|steps|pedestrian|cycleway|track/.test(t.highway)) {
        out.paths.push(line);
      }
      continue;
    }

    if (el.type === "node" && t.natural === "tree") {
      const [x, y] = project([el.lon, el.lat]);
      out.trees.push(toPath(scribble(x, y, (3 + rand() * 2.2) * scale * 0.9 + 3, rand)));
      continue;
    }

    if (t.natural === "tree_row" && el.geometry) {
      const pts = densify(el.geometry.map((g) => project([g.lon, g.lat])), 8 * scale + 6);
      for (const [x, y] of pts) out.trees.push(toPath(scribble(x, y, 3.5 * scale * 0.9 + 3, rand)));
      continue;
    }

    const isWater = t.natural === "water" || (t.waterway && t.waterway !== "riverbank" && el.type === "way");
    const isGreen = /park|garden/.test(t.leisure ?? "") || /forest|orchard/.test(t.landuse ?? "") || /wood|scrub/.test(t.natural ?? "");
    const isGrass = /grass|meadow|recreation_ground|village_green|vineyard/.test(t.landuse ?? "") || /grassland|wetland/.test(t.natural ?? "") || t.leisure === "playground";
    const isCemetery = t.landuse === "cemetery" || t.amenity === "grave_yard";

    if (t.waterway && el.geometry) {
      const pts = el.geometry.map((g) => project([g.lon, g.lat]));
      if (intersectsFrame(pts, 20)) out.water.push({ line: toPath(ink(simplify(pts, 0.4))), w: t.waterway === "river" ? 5 : 1.6 });
      continue;
    }

    for (const rings of areasOf(el, project)) {
      if (!intersectsFrame(rings[0], 20) || rings[0].length < 4) continue;
      if (isWater) out.water.push({ rings });
      else if (isCemetery) out.cemetery.push(rings);
      else if (isGreen) out.green.push(rings);
      else if (isGrass) out.grass.push(rings);
    }
  }

  // Area textures use conventional map symbols, never invented features.
  const waterSvg = out.water
    .map((w) => {
      if (w.line) return `<path d="${w.line}" stroke-width="${w.w}"/>`;
      const ripples = hatch(w.rings, 0, 7, { inset: 3, rand })
        .filter(() => rand() < 0.75)
        .map(([a, b]) => {
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const segs = [];
          for (let s = rand() * 14; s < len - 6; s += 14 + rand() * 18) {
            const t0 = s / len, t1 = Math.min(1, (s + 6 + rand() * 6) / len);
            segs.push(toPath([[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]].map(wob)));
          }
          return segs.join("");
        })
        .join("");
      return `<path d="${w.rings.map((r) => toPath(ink(simplify(r, 0.4)), { closed: true })).join("")}" stroke-width="1.6"/><path d="${ripples}" stroke-width="0.6"/>`;
    })
    .join("");

  const scatter = (rings, gap, draw) => {
    const [x0, y0, x1, y1] = bbox(rings[0]);
    const marks = [];
    for (let y = Math.max(y0, 0); y < Math.min(y1, SIZE); y += gap) {
      for (let x = Math.max(x0, 0); x < Math.min(x1, SIZE); x += gap) {
        const p = [x + (rand() - 0.5) * gap * 0.8, y + (rand() - 0.5) * gap * 0.8];
        if (pointInRings(p, rings)) marks.push(draw(p));
      }
    }
    return marks.join("");
  };
  const treeGap = Math.max(13, 10 * scale);
  const greenSvg = out.green
    .map((rings) => `<path d="${rings.map((r) => toPath(ink(simplify(r, 0.4)), { closed: true })).join("")}" stroke-width="0.7" stroke-dasharray="1.5 2.5"/><path class="trees" d="${scatter(rings, treeGap, ([x, y]) => toPath(scribble(x, y, treeGap * 0.36, rand)))}" stroke-width="0.7"/>`)
    .join("");
  const grassSvg = out.grass
    .map((rings) => `<path d="${scatter(rings, 11, ([x, y]) => toPath([[x - 1.6, y + 1.4], [x, y - 1.8], [x + 1.6, y + 1.2]]))}" stroke-width="0.5"/>`)
    .join("");
  const cemeterySvg = out.cemetery
    .map((rings) => `<path d="${rings.map((r) => toPath(ink(simplify(r, 0.4)), { closed: true })).join("")}" stroke-width="0.9"/><path d="${scatter(rings, 12, ([x, y]) => `M${x.toFixed(1)} ${(y - 3).toFixed(1)}v6M${(x - 2).toFixed(1)} ${(y - 1).toFixed(1)}h4`)}" stroke-width="0.6"/>`)
    .join("");

  const widths = Object.keys(out.casing).sort((a, b) => b - a);
  const casingSvg = widths.map((w) => `<path d="${out.casing[w].join("")}" stroke-width="${(+w + 2.6).toFixed(1)}"/>`).join("");
  const fillSvg = widths.map((w) => `<path d="${out.fill[w].join("")}" stroke-width="${w}"/>`).join("");

  const buildingSvg = out.buildings
    .map((b) => `<g class="b"><path class="h" d="${b.hatch}" stroke-width="${b.hw}"/><path class="o" d="${b.outline}" stroke-width="${b.w}"/></g>`)
    .join("");

  // The place itself: heavier outline, cross hatching if it is a building.
  const targetIsBuilding = targetRaw.elements.some((e) => e.tags?.building);
  const targetSvg = targetAreas
    .map((rings) => {
      const outline = rings.map((r) => toPath(ink(simplify(r, 0.3), 4), { closed: true })).join("");
      const echo = rings.map((r) => toPath(densify(simplify(r, 0.3), 4).map(wobbler(place.slug + "echo", 1.4, 0.05)), { closed: true })).join("");
      let fill = "";
      if (targetIsBuilding) {
        const a = dominantAngle(rings[0]);
        fill = [a + Math.PI / 4, a - Math.PI / 4]
          .map((ang) => hatch(rings, ang, 2.2, { inset: 1, rand }).map((s) => toPath(s.map(wob))).join(""))
          .join("");
      }
      return `${fill ? `<path class="h" d="${fill}" stroke-width="0.6"/>` : ""}<path class="o" d="${outline}" stroke-width="3.4"/><path class="o" d="${echo}" stroke-width="1"/>`;
    })
    .join("");

  // Place label in a small hand-drawn cartouche, with a leader line.
  const targetPts = targetAreas.flat(2);
  const tc = targetPts.length ? centroid(targetAreas[0][0]) : [SIZE / 2, SIZE / 2];
  const tBox = targetPts.length ? bbox(targetPts) : [tc[0] - 10, tc[1] - 10, tc[0] + 10, tc[1] + 10];
  const title = place.name.toUpperCase();
  const labelSize = 15;
  const lw = lettering(title, { x: 0, y: 0, size: labelSize, tracking: 0.12 }).width;
  const above = tBox[1] > SIZE * 0.32;
  let ly = above ? tBox[1] - 46 : tBox[3] + 52;
  ly = Math.max(MARGIN + 34, Math.min(SIZE - MARGIN - 60, ly));
  const lx = Math.max(MARGIN + lw / 2 + 18, Math.min(SIZE - MARGIN - lw / 2 - 18, tc[0]));
  const placeLabel = lettering(title, { x: lx, y: ly, size: labelSize, tracking: 0.12, seed: place.slug });
  const boxPts = [[lx - lw / 2 - 10, ly - 13], [lx + lw / 2 + 10, ly - 13], [lx + lw / 2 + 10, ly + 13], [lx - lw / 2 - 10, ly + 13]];
  const cartouche = toPath(densify([...boxPts, boxPts[0]], 8).map(wobbler(place.slug + "box", 1.2, 0.08)), { closed: true });
  const leaderEnd = [tc[0], above ? tBox[1] - 4 : tBox[3] + 4];
  const leader = toPath(densify([[lx, above ? ly + 13 : ly - 13], leaderEnd], 6).map(wob));

  // A few street names, set along the longest straight run of each street.
  const streetLabels = [];
  const seen = new Set();
  const candidates = out.labels
    .map((l) => {
      let best = null;
      for (let i = 1; i < l.pts.length; i++) {
        const [a, b] = [l.pts[i - 1], l.pts[i]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const inFrame = mid[0] > MARGIN + 60 && mid[0] < SIZE - MARGIN - 60 && mid[1] > MARGIN + 40 && mid[1] < SIZE - MARGIN - 70;
        if (inFrame && (!best || len > best.len)) best = { len, mid, a, b };
      }
      return best && { ...l, ...best };
    })
    .filter(Boolean)
    .sort((a, b) => b.len - a.len);
  const clashes = (p) => streetLabels.some((s) => Math.hypot(s.p[0] - p[0], s.p[1] - p[1]) < 110) || Math.hypot(p[0] - lx, p[1] - ly) < lw / 2 + 50;
  for (const c of candidates) {
    if (streetLabels.length >= 3) break;
    const name = c.name.toUpperCase().replace(/\bSTREET\b/, "ST.").replace(/\bAVENUE\b/, "AVE.");
    if (seen.has(name) || clashes(c.mid)) continue;
    const size = Math.max(7, Math.min(11, c.w * 0.62));
    const width = lettering(name, { x: 0, y: 0, size, tracking: 0.14 }).width;
    if (width > c.len * 1.6) continue;
    let angle = Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]);
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;
    seen.add(name);
    const l = lettering(name, { x: c.mid[0], y: c.mid[1], size, angle, tracking: 0.14, seed: name });
    streetLabels.push({ p: c.mid, svg: `<path transform="${l.transform}" d="${l.d}"/>` });
  }

  // Frame furniture: north arrow, scale bar, coordinates.
  const north = lettering("N", { x: SIZE - MARGIN - 26, y: MARGIN + 46, size: 12 });
  const barMetres = radius > 400 ? 200 : radius > 220 ? 100 : 50;
  const barPx = barMetres * scale;
  const bx = MARGIN + 22, by = SIZE - MARGIN - 22;
  const barLabel = lettering(`${barMetres} M`, { x: bx + barPx + 10, y: by, size: 9, anchor: "start" });
  const coordLabel = lettering(`${lat.toFixed(4)} N  ${lon.toFixed(4)} E`, { x: SIZE - MARGIN - 18, y: SIZE - MARGIN - 22, size: 9, anchor: "end", tracking: 0.1 });
  const frame = toPath(densify([[MARGIN, MARGIN], [SIZE - MARGIN, MARGIN], [SIZE - MARGIN, SIZE - MARGIN], [MARGIN, SIZE - MARGIN], [MARGIN, MARGIN]], 10).map(wobbler(place.slug + "frame", 0.7, 0.05)));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" role="img" aria-labelledby="t-${place.slug}">
<title id="t-${place.slug}">Hand-inked plan of ${place.name.replace(/&/g, "&amp;")} and its surroundings. Data: OpenStreetMap contributors, ODbL.</title>
<defs>
<filter id="w-${place.slug}" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="${Math.floor(rand() * 99)}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/></filter>
<clipPath id="c-${place.slug}"><rect x="${MARGIN}" y="${MARGIN}" width="${INNER}" height="${INNER}"/></clipPath>
</defs>
<rect width="${SIZE}" height="${SIZE}" fill="${PAPER}"/>
<g clip-path="url(#c-${place.slug})"><g filter="url(#w-${place.slug})" fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">
<g class="pm-ground">${waterSvg}${grassSvg}${greenSvg}${cemeterySvg}</g>
<g class="pm-roads"><g class="casing">${casingSvg}</g><g class="corridor" stroke="${PAPER}">${fillSvg}</g><path class="paths" d="${out.paths.join("")}" stroke-width="0.7" stroke-dasharray="2 2.6"/></g>
<g class="pm-buildings">${buildingSvg}</g>
<g class="pm-trees"><path d="${out.trees.join("")}" stroke-width="0.8"/></g>
<g class="pm-target">${targetSvg}</g>
</g></g>
<g class="pm-labels" fill="${INK}">
${streetLabels.map((s) => s.svg).join("")}
<path class="leader" d="${leader}" fill="none" stroke="${INK}" stroke-width="0.9"/>
<path class="cartouche" d="${cartouche}" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>
<path transform="${placeLabel.transform}" d="${placeLabel.d}"/>
</g>
<g class="pm-frame" fill="${INK}">
<path d="${frame}" fill="none" stroke="${INK}" stroke-width="1.2"/>
<path d="M${SIZE - MARGIN - 26} ${MARGIN + 18}l-6 16l6 -4l6 4z" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>
<path transform="${north.transform}" d="${north.d}"/>
<path d="M${bx} ${by}h${barPx.toFixed(1)}M${bx} ${by - 4}v8M${(bx + barPx).toFixed(1)} ${by - 4}v8M${(bx + barPx / 2).toFixed(1)} ${by - 2.5}v5" fill="none" stroke="${INK}" stroke-width="1"/>
<path transform="${barLabel.transform}" d="${barLabel.d}"/>
<path transform="${coordLabel.transform}" d="${coordLabel.d}"/>
</g>
</svg>`;

  await writeFile(`public/places/${place.slug}.svg`, svg);
  console.log(`  ${out.buildings.length} buildings, ${out.trees.length} trees, ${streetLabels.length} street labels, radius ${Math.round(radius)} m, ${(svg.length / 1024).toFixed(0)} KB`);
}

await mkdir("public/places", { recursive: true });
for (const place of places) {
  if (only && place.slug !== only) continue;
  await drawPlace(place);
}
