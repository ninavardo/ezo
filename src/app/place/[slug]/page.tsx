import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Footer } from "@/components/Footer";
import { PlaceDrawing } from "@/components/place/PlaceDrawing";
import { districtName, districts, formatCoord, getPlace, places } from "@/lib/data";

export function generateStaticParams() {
  return places.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/place/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const place = getPlace(slug);
  if (!place) return {};
  const district = districtName(place.district);
  return {
    title: `${place.name}, ${district}`,
    description: place.story,
    alternates: { canonical: `/place/${place.slug}` },
    openGraph: { title: `${place.name} · ezo`, description: place.story, type: "article" },
  };
}

export default function PlacePage({ params }: PageProps<"/place/[slug]">) {
  return (
    <>
      <Suspense fallback={<PlaceSkeleton />}>
        <PlaceContent params={params} />
      </Suspense>
      <Footer />
    </>
  );
}

function PlaceSkeleton() {
  return (
    <div className="px-[var(--gutter)] pt-[calc(var(--nav-h)+3rem)] md:pt-[calc(var(--nav-h)+5rem)]" aria-busy="true">
      <div className="mb-10 border-b border-ink pb-4 md:mb-16">
        <p className="label">Drawing</p>
      </div>
      <div className="grid md:grid-cols-12">
        <div className="aspect-square border border-ink md:col-span-7" />
      </div>
    </div>
  );
}

async function PlaceContent({ params }: { params: PageProps<"/place/[slug]">["params"] }) {
  const { slug } = await params;
  const place = getPlace(slug);
  if (!place) notFound();

  const index = districts.findIndex((d) => d.slug === place.district);
  const i = places.indexOf(place);
  const next = places[(i + 1) % places.length];
  const prev = places[(i - 1 + places.length) % places.length];
  const { lat, lon } = place.coordinates;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: place.name,
    alternateName: place.nameLocal,
    description: place.story,
    geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lon },
    address: { "@type": "PostalAddress", addressLocality: "Tbilisi", addressCountry: "GE" },
    sameAs: place.sources.map((s) => s.url),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="px-[var(--gutter)] pt-[calc(var(--nav-h)+3rem)] md:pt-[calc(var(--nav-h)+5rem)]">
        <header className="mb-10 flex flex-wrap items-baseline justify-between gap-4 border-b border-ink pb-4 md:mb-16">
          <p className="label">
            District {String(index + 1).padStart(2, "0")} / {String(districts.length).padStart(2, "0")}, {districtName(place.district)}
          </p>
          <p className="label">
            {place.verified ? `Verified in OpenStreetMap, ${place.verifiedAt}` : "Not yet verified"}
          </p>
        </header>

        <PlaceDrawing slug={place.slug} name={place.name}>
          <p data-reveal className="label">{place.kind}</p>
          <h1 data-reveal className="mt-4 font-serif text-5xl font-light leading-[0.95] tracking-[-0.01em] md:text-7xl">
            {place.name}
          </h1>
          <p data-reveal lang="ka" className="mt-4 font-mono text-sm">
            {place.nameLocal}
          </p>
          <p data-reveal className="mt-10 font-serif text-xl leading-snug md:text-2xl">
            {place.story}
          </p>

          <dl className="mt-12 border-t border-ink">
            <div data-reveal className="grid grid-cols-3 gap-4 border-b border-ink py-4">
              <dt className="label">How to find it</dt>
              <dd className="col-span-2 font-serif text-lg leading-snug">{place.howToFind}</dd>
            </div>
            <div data-reveal className="grid grid-cols-3 gap-4 border-b border-ink py-4">
              <dt className="label">Coordinates</dt>
              <dd className="label col-span-2">
                <a
                  className="link-line"
                  href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=19/${lat}/${lon}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {formatCoord(lat, "N", "S")}, {formatCoord(lon, "E", "W")}
                </a>
              </dd>
            </div>
            <div data-reveal className="grid grid-cols-3 gap-4 border-b border-ink py-4">
              <dt className="label">Sources</dt>
              <dd className="col-span-2">
                <ul className="space-y-1">
                  {place.sources.map((s) => (
                    <li key={s.url}>
                      <a className="label link-line" href={s.url} target="_blank" rel="noreferrer">
                        {s.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
        </PlaceDrawing>

        <nav aria-label="More places" className="mt-24 grid grid-cols-2 border-t border-ink">
          <Link href={`/place/${prev.slug}`} className="group border-r border-ink py-6 pr-4">
            <span className="label">Previous, {districtName(prev.district)}</span>
            <span className="mt-2 block font-serif text-2xl italic leading-tight transition-transform duration-500 group-hover:-translate-x-1 md:text-4xl">
              {prev.name}
            </span>
          </Link>
          <Link href={`/place/${next.slug}`} className="group py-6 pl-4 text-right">
            <span className="label">Next, {districtName(next.district)}</span>
            <span className="mt-2 block font-serif text-2xl italic leading-tight transition-transform duration-500 group-hover:translate-x-1 md:text-4xl">
              {next.name}
            </span>
          </Link>
        </nav>
      </article>
    </>
  );
}
