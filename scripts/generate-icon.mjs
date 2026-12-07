// Draws the favicon: a lowercase "e" in the display serif, as an outline so it needs no font.
// Output: src/app/icon.svg
// Usage: node scripts/generate-icon.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import { INK, PAPER } from "./lib/ink.mjs";

const file = path.resolve("node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff");
const buf = readFileSync(file);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

const SIZE = 64;
const glyph = font.charToGlyph("e");
const probe = glyph.getPath(0, 0, 100).getBoundingBox();
const scale = (SIZE * 0.62) / Math.max(probe.x2 - probe.x1, probe.y2 - probe.y1);
const fontSize = 100 * scale;
const box = glyph.getPath(0, 0, fontSize).getBoundingBox();
const x = (SIZE - (box.x2 - box.x1)) / 2 - box.x1;
const y = (SIZE - (box.y2 - box.y1)) / 2 - box.y1;
const d = glyph.getPath(x, y, fontSize).toPathData({ decimalPlaces: 2, flipY: false });

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
<rect width="${SIZE}" height="${SIZE}" rx="12" fill="${PAPER}"/>
<path d="${d}" fill="${INK}"/>
</svg>
`;
writeFileSync("src/app/icon.svg", svg);
console.log(`src/app/icon.svg, ${svg.length} bytes`);
