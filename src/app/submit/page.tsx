import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { SubmitForm } from "@/components/SubmitForm";
import { districts } from "@/lib/data";

export const metadata: Metadata = {
  title: "Submit",
  description: "Suggest a hidden place in Tbilisi. Every suggestion is verified in OpenStreetMap before it goes on the map.",
  alternates: { canonical: "/submit" },
};

export default function SubmitPage() {
  return (
    <>
      <section className="px-[var(--gutter)] pt-[calc(var(--nav-h)+3rem)] md:pt-[calc(var(--nav-h)+6rem)]">
        <header className="mb-16 grid gap-6 md:mb-20 md:grid-cols-12">
          <p className="label md:col-span-3">Submit</p>
          <div className="md:col-span-9">
            <h1 className="font-serif text-5xl font-light leading-[0.95] md:text-8xl">
              Know a <em>courtyard?</em>
            </h1>
            <p className="mt-8 max-w-2xl font-serif text-xl leading-snug md:text-2xl">
              Tell us about a real place that most visitors walk past. It has to exist in OpenStreetMap, and every fact
              has to come from a source.
            </p>
          </div>
        </header>
        <SubmitForm districts={districts.map(({ slug, name }) => ({ slug, name }))} />
      </section>
      <Footer />
    </>
  );
}
