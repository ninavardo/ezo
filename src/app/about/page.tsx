import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "About",
  description: "Why ezo shows only real, verified, non-touristy places in Tbilisi, and how each one gets on the map.",
  alternates: { canonical: "/about" },
};

const RULES = [
  {
    title: "Every place exists.",
    text: "It must be found by name in OpenStreetMap, with real coordinates, inside the boundary of the district it belongs to. A script checks this again before anything is published.",
  },
  {
    title: "Every fact has a source.",
    text: "Stories use only what an open source says, and each page links to that source so you can read it yourself.",
  },
  {
    title: "Nothing is guessed.",
    text: "If a place cannot be verified, its district stays marked coming soon. An empty courtyard is better than an invented one.",
  },
  {
    title: "Every line is data.",
    text: "The maps are not illustrations of an idea of Tbilisi. A script draws them from the real streets, buildings and trees around each place, then lets the line wobble like a hand would.",
  },
];

export default function AboutPage() {
  return (
    <>
      <article className="px-[var(--gutter)] pt-[calc(var(--nav-h)+3rem)] md:pt-[calc(var(--nav-h)+6rem)]">
        <header className="grid gap-6 border-b border-ink pb-10 md:grid-cols-12">
          <p className="label md:col-span-3">About, a manifesto</p>
          <h1 className="font-serif text-5xl font-light leading-[0.95] md:col-span-9 md:text-8xl">
            Only real places. <em>Only quiet ones.</em>
          </h1>
        </header>

        <div className="mt-16 grid gap-10 md:mt-24 md:grid-cols-12">
          <p className="label md:col-span-3">01, the word</p>
          <div className="space-y-6 font-serif text-2xl leading-snug md:col-span-7 md:text-3xl">
            <p>
              <em>Ezo</em> is the Georgian word for courtyard: the shared space behind the street, where a city keeps
              what it never puts on a postcard.
            </p>
            <p>
              This map shows one such place in each of Tbilisi&apos;s ten districts. None of them are landmarks. They are
              a garden with one of the world&apos;s first children&apos;s railways, an Armenian church damaged by fire, the
              old Soviet Ministry of Highways, a salt lake whose surface is slowly shrinking.
            </p>
          </div>
        </div>

        <div className="mt-24 grid gap-10 md:grid-cols-12">
          <p className="label md:col-span-3">02, the rules</p>
          <ol className="border-t border-ink md:col-span-9">
            {RULES.map((r, i) => (
              <li key={r.title} className="grid gap-4 border-b border-ink py-8 md:grid-cols-9">
                <span className="label md:col-span-1">{String(i + 1).padStart(2, "0")}</span>
                <h2 className="font-serif text-3xl leading-tight md:col-span-3">{r.title}</h2>
                <p className="font-serif text-xl leading-snug md:col-span-5">{r.text}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-24 grid gap-10 md:grid-cols-12">
          <p className="label md:col-span-3">03, why not the famous ones</p>
          <div className="space-y-6 font-serif text-xl leading-snug md:col-span-6 md:text-2xl">
            <p>
              The famous places of Tbilisi are already drawn, photographed and reviewed many times over. They do not need
              another map.
            </p>
            <p>
              ezo looks for the places people walk past: the ones you only find if someone who lives there tells you to
              turn left into the courtyard.
            </p>
            <p>
              Know one?{" "}
              <Link href="/submit" className="link-line italic">
                Suggest it
              </Link>
              . It will be checked in OpenStreetMap before it appears.
            </p>
          </div>
        </div>

        <div className="mt-24 grid gap-10 md:grid-cols-12">
          <p className="label md:col-span-3">04, credits</p>
          <ul className="label space-y-2 md:col-span-9">
            <li>
              Map data:{" "}
              <a className="link-line" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap contributors, ODbL
              </a>
            </li>
            <li>
              Facts:{" "}
              <a className="link-line" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
                Wikipedia contributors, CC BY-SA
              </a>
            </li>
            <li>Type: Cormorant Garamond, IBM Plex Mono, Architects Daughter</li>
          </ul>
        </div>
      </article>
      <Footer />
    </>
  );
}
