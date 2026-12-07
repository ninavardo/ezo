// Geometry and "hand-inked" drawing helpers shared by the map generators.
import { readFileSync } from "node:fs";
import path from "node:path";
import opentype from "opentype.js";

export const INK = "#0A0A0A";
export const PAPER = "#F5F3EF";

// Deterministic randomness so regenerated maps stay stable between runs.
export function rng(seed) {
  let a = typeof seed === "string" ? hashString(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Smooth value noise, used to bend lines the way a hand does.
export function makeNoise(seed) {
  const r = rng(seed);
  const perm = new Float64Array(512);
  for (let i = 0; i < 512; i++) perm[i] = r() * 2 - 1;
  const hash = (x, y) => perm[(((x * 73856093) ^ (y * 19349663)) >>> 0) % 512];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = smooth(x - xi), yf = smooth(y - yi);
    const a = hash(xi, yi), b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

export function wobbler(seed, amp, freq) {
  const nx = makeNoise(seed + ":x");
  const ny = makeNoise(seed + ":y");
  return ([x, y]) => [x + nx(x * freq, y * freq) * amp, y + ny(x * freq, y * freq) * amp];
}

// Equirectangular projection, accurate enough at city scale.
export function projector({ lat0, lon0, scale, originX = 0, originY = 0 }) {
  const k = Math.cos((lat0 * Math.PI) / 180);
  return ([lon, lat]) => [originX + (lon - lon0) * k * scale, originY + (lat0 - lat) * scale];
}

export function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const sq = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxD = 0, index = -1;
    const [ax, ay] = points[first], [bx, by] = points[last];
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i];
      let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = ax + t * dx - px, ey = ay + t * dy - py;
      const d = ex * ex + ey * ey;
      if (d > maxD) { maxD = d; index = i; }
    }
    if (maxD > sq) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

// Insert points so long straight segments can still bend under wobble.
export function densify(points, step) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 0; j < n; j++) out.push([ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n]);
  }
  out.push(points[points.length - 1]);
  return out;
}

const fmt = (n, p) => {
  const s = n.toFixed(p);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
};

// Compact number: no trailing zeros, no leading zero (0.5 is .5, -0.5 is -.5).
const short = (n, p) => fmt(n, p).replace(/^(-?)0\./, "$1.").replace(/^-0$/, "0");

/**
 * Relative path data with implicit repeated commands. Deltas are taken between
 * rounded points so rounding error never accumulates along long lines.
 */
export function toPath(points, { closed = false, precision = 1 } = {}) {
  if (!points.length) return "";
  const k = 10 ** precision;
  const r = (v) => Math.round(v * k);
  let px = r(points[0][0]);
  let py = r(points[0][1]);
  let d = `M${short(px / k, precision)} ${short(py / k, precision)}`;
  let body = "";
  let prev = "";
  for (let i = 1; i < points.length; i++) {
    const x = r(points[i][0]);
    const y = r(points[i][1]);
    if (x === px && y === py) continue;
    for (const v of [short((x - px) / k, precision), short((y - py) / k, precision)]) {
      // A separator is only needed when the next token could be read as part of the previous one.
      const glue = !prev || v[0] === "-" || (v[0] === "." && prev.includes("."));
      body += glue ? v : ` ${v}`;
      prev = v;
    }
    px = x;
    py = y;
  }
  if (body) d += `l${body}`;
  return closed ? d + "z" : d;
}

export function polygonArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return a / 2;
}

export function centroid(ring) {
  let x = 0, y = 0, a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    x += (ring[j][0] + ring[i][0]) * f;
    y += (ring[j][1] + ring[i][1]) * f;
    a += f;
  }
  if (!a) return ring[0];
  return [x / (3 * a), y / (3 * a)];
}

export function bbox(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) {
    if (x < x0) x0 = x; if (y < y0) y0 = y;
    if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

export function pointInRings([x, y], rings) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

// Pole of inaccessibility approximation: good label anchor for odd shapes.
export function labelPoint(rings, samples = 40) {
  const [x0, y0, x1, y1] = bbox(rings[0]);
  let best = centroid(rings[0]), bestD = -1;
  for (let i = 0; i <= samples; i++) {
    for (let j = 0; j <= samples; j++) {
      const p = [x0 + ((x1 - x0) * i) / samples, y0 + ((y1 - y0) * j) / samples];
      if (!pointInRings(p, rings)) continue;
      let d = Infinity;
      for (const ring of rings) {
        for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) {
          d = Math.min(d, segDist(p, ring[l], ring[k]));
        }
      }
      if (d > bestD) { bestD = d; best = p; }
    }
  }
  return best;
}

export function segDist([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + t * dx - px, ay + t * dy - py);
}

// Parallel hatch lines clipped to a polygon (even-odd, so holes stay open).
export function hatch(rings, angle, spacing, { inset = 0, jitter = 0, rand = Math.random } = {}) {
  const cos = Math.cos(-angle), sin = Math.sin(-angle);
  const rot = ([x, y]) => [x * cos - y * sin, x * sin + y * cos];
  const back = ([x, y]) => [x * cos + y * sin, -x * sin + y * cos];
  const rr = rings.map((r) => r.map(rot));
  const ys = rr.flat().map((p) => p[1]);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const segments = [];
  for (let y = minY + spacing * (0.3 + rand() * 0.4); y < maxY; y += spacing * (1 + (rand() - 0.5) * jitter)) {
    const xs = [];
    for (const ring of rr) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xa, ya] = ring[j], [xb, yb] = ring[i];
        if (ya > y !== yb > y) xs.push(xa + ((y - ya) * (xb - xa)) / (yb - ya));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = xs[k] + inset, b = xs[k + 1] - inset;
      if (b - a > spacing * 0.6) segments.push([back([a, y]), back([b, y])]);
    }
  }
  return segments;
}

// Dominant edge direction of a ring, so roof hatching follows the building.
export function dominantAngle(ring) {
  let best = 0, bestLen = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const len = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]);
    if (len > bestLen) { bestLen = len; best = Math.atan2(ring[i][1] - ring[j][1], ring[i][0] - ring[j][0]); }
  }
  return best;
}

// A tree as a small looping scribble, never a perfect circle.
export function scribble(cx, cy, r, rand) {
  const pts = [];
  const turns = 1.6 + rand() * 0.8;
  const steps = Math.round((r < 6 ? 11 : 16) * turns);
  const phase = rand() * Math.PI * 2;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns * Math.PI * 2 + phase;
    const rr = r * (0.75 + 0.25 * Math.sin(t * 2.7 + phase) + (rand() - 0.5) * 0.18) * (1 - (i / steps) * 0.25);
    pts.push([cx + Math.cos(t) * rr, cy + Math.sin(t) * rr]);
  }
  return pts;
}

// Hand lettering: glyph outlines from Architects Daughter, so SVGs need no fonts.
let font;
export function handFont() {
  if (!font) {
    const file = path.resolve(
      "node_modules/@fontsource/architects-daughter/files/architects-daughter-latin-400-normal.woff",
    );
    const buf = readFileSync(file);
    font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return font;
}

export function lettering(text, { x, y, size, angle = 0, anchor = "middle", tracking = 0.06, seed = text }) {
  const f = handFont();
  const rand = rng(seed);
  const glyphs = f.stringToGlyphs(text);
  const scale = size / f.unitsPerEm;
  const advances = glyphs.map((g) => (g.advanceWidth || 0) * scale + size * tracking);
  const width = advances.reduce((a, b) => a + b, 0) - size * tracking;
  let cursor = anchor === "middle" ? -width / 2 : anchor === "end" ? -width : 0;
  let d = "";
  glyphs.forEach((g, i) => {
    // Each letter sits a little off the baseline, like real lettering.
    const dy = (rand() - 0.5) * size * 0.08;
    d += glyphPath(g.getPath(cursor, size * 0.35 + dy, size));
    cursor += advances[i];
  });
  const deg = (angle * 180) / Math.PI;
  return {
    d,
    width,
    transform: `translate(${fmt(x, 1)} ${fmt(y, 1)})${deg ? ` rotate(${fmt(deg, 1)})` : ""}`,
  };
}

// opentype's own serializer can glue numbers together ("-248.10-250.5"),
// so path data is written here with explicit separators.
function glyphPath(p) {
  const n = (v) => fmt(v, 2);
  return p.commands
    .map((c) => {
      if (c.type === "M" || c.type === "L") return `${c.type}${n(c.x)} ${n(c.y)}`;
      if (c.type === "Q") return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
      if (c.type === "C") return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
      return "Z";
    })
    .join("");
}

// Georgian (Mkhedruli) to Latin, national romanization, for street labels.
const KA = {
  ა: "a", ბ: "b", გ: "g", დ: "d", ე: "e", ვ: "v", ზ: "z", თ: "t", ი: "i", კ: "k", ლ: "l", მ: "m",
  ნ: "n", ო: "o", პ: "p", ჟ: "zh", რ: "r", ს: "s", ტ: "t", უ: "u", ფ: "p", ქ: "k", ღ: "gh", ყ: "q",
  შ: "sh", ჩ: "ch", ც: "ts", ძ: "dz", წ: "ts", ჭ: "ch", ხ: "kh", ჯ: "j", ჰ: "h",
};
export function romanize(s) {
  return [...s].map((c) => KA[c] ?? c).join("");
}

export function englishName(tags = {}) {
  return tags["name:en"] || tags["int_name"] || (tags.name ? romanize(tags.name) : "");
}
