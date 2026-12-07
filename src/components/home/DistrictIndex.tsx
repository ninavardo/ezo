import Link from "next/link";
import { districts, placeForDistrict } from "@/lib/data";

const rowClass =
  "grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-4 gap-y-2 py-6 md:flex md:gap-4 md:py-8";

/** The ten districts as a list. Keyboard path into the map, and the mobile picker. */
export function DistrictIndex() {
  return (
    <section aria-labelledby="index-title" className="px-[var(--gutter)] pt-32 md:pt-48">
      <div className="mb-14 grid gap-6 md:grid-cols-12">
        <p className="label md:col-span-3">Index</p>
        <h2 id="index-title" className="font-serif text-4xl font-light leading-[1.05] md:col-span-7 md:text-6xl">
          Ten districts, ten courtyards. One quiet place in each.
        </h2>
      </div>
      <ol className="border-t border-ink">
        {districts.map((d, i) => {
          const place = placeForDistrict(d.slug);
          const row = (
            <>
              <span className="label w-10 shrink-0 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <span className="label shrink-0 md:w-56">{d.name}</span>
              <span className="col-start-2 row-start-2 min-w-0 flex-1 font-serif text-[1.75rem] leading-tight md:text-4xl">
                {place ? place.name : <em className="opacity-100">Coming soon</em>}
              </span>
              <span className="label hidden shrink-0 md:block md:w-40">{place?.kind ?? ""}</span>
              {place && (
                <span aria-hidden="true" className="col-start-3 row-span-2 row-start-1 self-center font-serif text-2xl transition-transform duration-500 group-hover:translate-x-2">
                  →
                </span>
              )}
            </>
          );
          return (
            <li key={d.slug} className="border-b border-ink">
              {place ? (
                <Link href={`/place/${place.slug}`} className={`group ${rowClass}`}>
                  {row}
                </Link>
              ) : (
                <div className={rowClass}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
