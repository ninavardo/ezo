// Overpass API client with mirror fallback, exponential backoff and a disk cache.
// Cached responses live in data/cache so maps can be regenerated without network.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const CACHE_DIR = path.resolve("data/cache");
const USER_AGENT = "ezo-map-generator/0.1 (hand-drawn Tbilisi map, non-commercial)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function overpass(query, { label = "query", refresh = false } = {}) {
  const key = createHash("sha1").update(query).digest("hex").slice(0, 16);
  const file = path.join(CACHE_DIR, `${label}-${key}.json`);
  if (!refresh && !process.env.EZO_REFRESH) {
    try {
      const cached = JSON.parse(await readFile(file, "utf8"));
      console.log(`  cache hit: ${path.basename(file)}`);
      return cached;
    } catch {}
  }

  let wait = 4000;
  for (let attempt = 0; attempt < 8; attempt++) {
    for (const endpoint of ENDPOINTS) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "User-Agent": USER_AGENT,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "data=" + encodeURIComponent(query),
          signal: AbortSignal.timeout(180_000),
        });
        const text = await res.text();
        if (!res.ok || !text.trimStart().startsWith("{")) {
          console.log(`  ${new URL(endpoint).host}: HTTP ${res.status}, trying next`);
          continue;
        }
        const json = JSON.parse(text);
        if (json.remark && /runtime error|timed out/i.test(json.remark)) {
          console.log(`  ${new URL(endpoint).host}: ${json.remark.slice(0, 80)}`);
          continue;
        }
        await mkdir(CACHE_DIR, { recursive: true });
        await writeFile(file, JSON.stringify(json));
        console.log(`  fetched ${json.elements.length} elements from ${new URL(endpoint).host}`);
        return json;
      } catch (err) {
        console.log(`  ${new URL(endpoint).host}: ${err.message}`);
      }
    }
    console.log(`  all endpoints busy, retrying in ${wait / 1000}s`);
    await sleep(wait);
    wait *= 2;
  }
  throw new Error(`Overpass query failed after retries: ${label}`);
}

export const osmUrl = (type, id) => `https://www.openstreetmap.org/${type}/${id}`;
