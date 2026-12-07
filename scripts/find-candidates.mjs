// Finds candidate places per district from real data, for human review.
// A candidate must: exist in OSM inside the district boundary, have a name,
// and link to Wikidata or Wikipedia so its story can be sourced.
// Output: data/candidates.json
// Usage: node scripts/find-candidates.mjs
import { readFile, writeFile } from "node:fs/promises";
import { overpass, osmUrl } from "./lib/overpass.mjs";

const UA = { "User-Agent": "ezo-map-generator/0.1 (non-commercial; place research)" };

// Landmarks every guidebook already covers. ezo skips them on purpose.
const TOURIST = /Narikala|Holy Trinity|Sameba|Bridge of Peace|Metekhi|Sioni|Rustaveli|Freedom Square|Mother of Georgia|Kartlis Deda|Abanotubani|Funicular|Mtatsminda Park|Parliament|Anchiskhati|Rike|Dry Bridge|Chronicles of Georgia|Leghvtakhevi|Botanical Garden|Opera|National Gallery|Georgian National Museum/i;

// Kinds of places that can be a quiet discovery. Institutions such as
// hospitals, universities and stadiums are left out.
const INTERESTING = [
  ["historic", /./],
  ["tourism", /^(museum|artwork|gallery|attraction|viewpoint)$/],
  ["amenity", /^(place_of_worship|library|theatre|arts_centre|cinema|grave_yard|fountain|monastery)$/],
  ["landuse", /^cemetery$/],
  ["leisure", /^(park|garden)$/],
  ["building", /^(church|chapel|cathedral|synagogue|mosque|monastery|civic|public)$/],
  ["man_made", /^(tower|bridge|water_tower)$/],
];
const kindOf = (tags) => INTERESTING.filter(([k, re]) => tags[k] && re.test(tags[k])).map(([k]) => `${k}=${tags[k]}`).join(", ");

const districts = JSON.parse(await readFile("data/districts.json", "utf8")).districts;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  let wait = 3000;
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { headers: UA });
    const text = await res.text();
    if (res.status === 404) return null;
    if (res.ok && text.startsWith("{")) return JSON.parse(text);
    await sleep(wait);
    wait *= 2;
  }
  throw new Error(`failed: ${url}`);
}

async function wikidata(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 45) {
    const batch = ids.slice(i, i + 45);
    const json = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks|descriptions|labels&languages=en|ka&ids=${batch.join("|")}`);
    Object.assign(out, json?.entities ?? {});
    await sleep(500);
  }
  return out;
}

async function summary(title) {
  await sleep(400);
  const j = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`);
  if (!j) return null;
  return { title: j.title, extract: j.extract, url: j.content_urls?.desktop?.page };
}

const result = {};
for (const d of districts) {
  console.log(`\n${d.name}`);
  const json = await overpass(
    `[out:json][timeout:120];area(id:${3600000000 + d.osmId})->.a;nwr(area.a)[name][~"^(wikidata|wikipedia)$"~"."];out center tags;`,
    { label: `cand-${d.slug}` },
  );
  const items = json.elements
    .filter((e) => e.tags.wikidata && kindOf(e.tags))
    .map((e) => ({
      osm: `${e.type}/${e.id}`,
      osmUrl: osmUrl(e.type, e.id),
      name: e.tags.name,
      nameEn: e.tags["name:en"] ?? null,
      lat: e.lat ?? e.center?.lat,
      lon: e.lon ?? e.center?.lon,
      kind: kindOf(e.tags),
      tags: e.tags,
      wikidata: e.tags.wikidata,
      wikipediaTag: e.tags.wikipedia ?? null,
    }))
    .filter((c) => c.lat);

  const wd = await wikidata([...new Set(items.map((c) => c.wikidata))]);
  for (const c of items) {
    const ent = wd[c.wikidata];
    c.sitelinks = ent?.sitelinks ? Object.keys(ent.sitelinks).length : 0;
    c.enwiki = ent?.sitelinks?.enwiki?.title ?? null;
    c.description = ent?.descriptions?.en?.value ?? null;
    c.label = ent?.labels?.en?.value ?? null;
    c.touristy = TOURIST.test(`${c.name} ${c.nameEn ?? ""} ${c.label ?? ""}`) || c.sitelinks > 25;
  }

  // Niche first: has an English article to source facts, but few sitelinks.
  const ranked = items
    .filter((c) => !c.touristy && c.enwiki)
    .sort((a, b) => a.sitelinks - b.sitelinks)
    .slice(0, 8);
  for (const c of ranked) c.summary = await summary(c.enwiki);
  result[d.slug] = ranked;
  ranked.forEach((c) => console.log(`  [${c.sitelinks}] ${c.label ?? c.name}  (${c.kind})  ${c.osmUrl}`));
}

await writeFile("data/candidates.json", JSON.stringify(result, null, 2));
console.log("\nwrote data/candidates.json");
