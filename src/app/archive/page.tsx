import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { districts, placeForDistrict } from "@/lib/data";

export const metadata: Metadata = {
  title: "Archive",
  description: "Every place on ezo, each one drawn as a small hand-inked plan from OpenStreetMap data.",
  alternates: { canonical: "/archive" },
};

export default function ArchivePage() {
  return (
    <>
      <section className="px-[var(--gutter)] pt-[calc(var(--nav-h)+3rem)] md:pt-[calc(var(--nav-h)+6rem)]">
        <header className="mb-16 grid gap-6 border-b border-ink pb-8 md:mb-24 md:grid-cols-12">
          <p className="label md:col-span-3">Archive, {districts.length} districts</p>
          <h1 className="font-serif text-5xl font-light leading-[0.95] md:col-span-8 md:text-8xl">
            Plans of <em>quiet places</em>
          </h1>
        </header>

        <ul className="grid gap-x-8 gap-y-20 sm:grid-cols-2 lg:grid-cols-3">
          {districts.map((d, i) => {
            const place = placeForDistrict(d.slug);
            const number = String(i + 1).padStart(2, "0");
            if (!place) {
              return (
                <li key={d.slug}>
                  <div className="label mb-3 flex justify-between">
                    <span>{number}</span>
                    <span>{d.name}</span>
                  </div>
                  <div className="grid aspect-square place-items-center border border-dashed border-ink">
                    <p className="font-serif text-3xl italic">Coming soon</p>
                  </div>
                </li>
              );
            }
            return (
              <li key={d.slug}>
                <Link href={`/place/${place.slug}`} className="archive-card group block">
                  <div className="label mb-3 flex justify-between">
                    <span>{number}</span>
                    <span>{d.name}</span>
                  </div>
                  <div className="relative aspect-square overflow-hidden border border-ink">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/places/${place.slug}.svg`}
                      alt={`Hand-inked plan of ${place.name}`}
                      loading={i < 3 ? "eager" : "lazy"}
                      decoding="async"
                      width={800}
                      height={800}
                      className="h-full w-full scale-[1.02] object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.16] group-focus-visible:scale-[1.16]"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 flex translate-y-full items-center justify-between border-t border-ink bg-paper px-4 py-3 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0"
                    >
                      <span className="label">{place.kind}</span>
                      <span className="label">Open →</span>
                    </span>
                  </div>
                  <h2 className="mt-5 font-serif text-3xl leading-tight">
                    <span className="link-line">{place.name}</span>
                  </h2>
                  <p className="label mt-2">
                    {place.coordinates.lat.toFixed(4)} N, {place.coordinates.lon.toFixed(4)} E
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      <Footer />
    </>
  );
}
