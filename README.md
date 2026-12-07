# ezo

_Ezo_ is Georgian for courtyard. This site is a hand-drawn, black and white map of Tbilisi: each of the ten districts reveals one quiet, non-touristy place, drawn as a small hand-inked plan.

Every place is real. It is found by name in OpenStreetMap, sits inside the boundary of its district, and links to a source for every fact in its story. If a district has no verified place, it is shown as "Coming soon".

## Running it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build, all pages prerendered
```

Set `NEXT_PUBLIC_SITE_URL` to the real domain before deploying. It is used for canonical links, the sitemap and social images.

## Receiving submissions

The Submit form sends each suggestion to your email through [Formspree](https://formspree.io), so the site needs no server or database.

The form is connected to `https://formspree.io/f/xbgyjnna` (set in `src/components/SubmitForm.tsx`). To use a different Formspree form, set `NEXT_PUBLIC_FORMSPREE_ID` in `.env.local` or in your host's environment variables.

Each email has the place name, district, location, story, source and, if given, the sender's email, so you can reply directly. If sending fails, the form says so instead of pretending it worked.

## How it is built

| Part | Where |
| --- | --- |
| Pages | `src/app`: `/`, `/archive`, `/place/[slug]`, `/about`, `/submit` |
| Home: hero, scroll drawing, graphite reveal | `src/components/home` |
| Place page drawing animation | `src/components/place/PlaceDrawing.tsx` |
| Places | `data/places.json` |
| Districts and map projection | `data/districts.json` (generated) |
| City map | `public/map/tbilisi.svg` (generated) |
| Place plans | `public/places/<slug>.svg` (generated) |
| Data scripts | `scripts/` |

Next.js (App Router), TypeScript, Tailwind, GSAP with ScrollTrigger and Lenis. The reveal effect is a plain 2D canvas mask. The site uses two colours only, `#0A0A0A` and `#F5F3EF`.

## Adding a place

1. **Find candidates.** `npm run places:candidates` lists, for every district, named OpenStreetMap features inside the district boundary that link to Wikidata or Wikipedia. Famous landmarks are filtered out. The result goes to `data/candidates.json`, with Wikipedia extracts saved in `data/sources/`.

2. **Choose one and write its entry** in `data/places.json`:

   ```json
   {
     "slug": "writers-house",
     "district": "mtatsminda",
     "name": "Writers' House of Georgia",
     "nameLocal": "მწერალთა სახლი",
     "kind": "House",
     "story": "Two or three sentences. Only facts that appear in the sources below.",
     "howToFind": "Ivane Machabeli Street 13, Sololaki.",
     "coordinates": { "lat": 41.6902494, "lon": 44.7996795 },
     "osm": { "type": "way", "id": 163798516, "name": "მწერალთა სახლი" },
     "sourceUrl": "https://www.openstreetmap.org/way/163798516",
     "sources": [
       { "label": "OpenStreetMap", "url": "https://www.openstreetmap.org/way/163798516" },
       { "label": "Wikipedia", "url": "https://en.wikipedia.org/wiki/Writers%27_House_of_Georgia" }
     ],
     "verified": false
   }
   ```

   `district` is one of the slugs in `data/districts.json`. `osm.name` must be the exact `name` tag of the element in OpenStreetMap. The coordinates come from the element itself, never from memory.

3. **Verify it.** `npm run places:verify` fetches every element live from OpenStreetMap and checks that the name matches exactly, that it is within 150 m of the stored coordinates, that it lies inside its district, and that every source link responds. It sets `verified` and `verifiedAt`, and writes a report to `data/verification.json`. **Only verified places appear on the site.**

4. **Draw its plan.** `npm run places:maps -- <slug>` draws `public/places/<slug>.svg` from the buildings, streets, trees, parks and water around the place. Run it without a slug to redraw all of them.

5. `npm run build`. The new place appears on the map, in the district index, in the archive, and at `/place/<slug>`.

## Regenerating the maps

```bash
npm run map            # public/map/tbilisi.svg and data/districts.json
npm run places:maps    # public/places/*.svg
```

The scripts query the [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) and fall back across several public mirrors. Responses are cached in `data/cache/`, which is not committed. With a warm cache the maps redraw offline in about a second. Set `EZO_REFRESH=1` to ignore the cache and fetch fresh data.

The ten districts are the official administrative districts of Tbilisi (OpenStreetMap `admin_level=10` relations), listed in `scripts/lib/districts.mjs`. Hand lettering is drawn as outlines from the Architects Daughter font, so the SVGs need no web fonts.

### Which steps need network access

| Step | Network |
| --- | --- |
| `npm run dev`, `npm run build` | No. All data and drawings are committed. |
| `npm run places:candidates` | Yes: Overpass, Wikidata and Wikipedia. |
| `npm run places:verify` | Yes, always. It checks live OpenStreetMap data and every source link on purpose. |
| `npm run map`, `npm run places:maps` | Only on a fresh clone or with `EZO_REFRESH=1`. Otherwise they use `data/cache/`. |

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Story facts from Wikipedia, CC BY-SA. Type: Cormorant Garamond, IBM Plex Mono, Architects Daughter.
