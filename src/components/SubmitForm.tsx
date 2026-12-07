"use client";

import { useRef, useState } from "react";
import Link from "next/link";

type District = { slug: string; name: string };
type Errors = Partial<Record<"name" | "district" | "location" | "why" | "source" | "email", string>>;

const FORMSPREE_ID = process.env.NEXT_PUBLIC_FORMSPREE_ID ?? "xbgyjnna";

const OSM_OR_COORDS = /openstreetmap\.org\/(node|way|relation)\/\d+|^-?\d{1,2}\.\d+\s*,\s*-?\d{1,3}\.\d+$/i;

function validate(data: FormData): Errors {
  const errors: Errors = {};
  const name = String(data.get("name") ?? "").trim();
  const district = String(data.get("district") ?? "");
  const location = String(data.get("location") ?? "").trim();
  const why = String(data.get("why") ?? "").trim();
  const source = String(data.get("source") ?? "").trim();
  if (name.length < 2) errors.name = "Give the place its name.";
  if (!district) errors.district = "Choose the district it is in.";
  if (!OSM_OR_COORDS.test(location)) errors.location = "Paste an OpenStreetMap link, or coordinates like 41.6902, 44.7997.";
  if (why.length < 20) errors.why = "A few sentences, please. What makes it worth the walk?";
  if (source && !/^https?:\/\//.test(source)) errors.source = "Links should start with http:// or https://";
  const email = String(data.get("email") ?? "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "That email address looks incomplete.";
  return errors;
}

const field = "w-full border-0 border-b border-ink bg-transparent px-0 py-3 font-serif text-2xl outline-none focus:border-b-2";

export function SubmitForm({ districts }: { districts: District[] }) {
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "failed">("idle");
  const formRef = useRef<HTMLFormElement>(null);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const found = validate(data);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (!FORMSPREE_ID) {
      console.warn("Submissions are not set up: add NEXT_PUBLIC_FORMSPREE_ID to .env.local, see README.");
      setStatus("failed");
      return;
    }
    const district = districts.find((d) => d.slug === data.get("district"));
    if (district) data.set("district", district.name);
    data.set("_subject", `ezo: ${data.get("name")}`);
    setStatus("sending");
    try {
      const res = await fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
        method: "POST",
        body: data,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error(String(res.status));
      setStatus("idle");
      setSent(String(data.get("name")));
      formRef.current?.reset();
    } catch {
      setStatus("failed");
    }
  };

  if (sent) {
    return (
      <div role="status" aria-live="polite" className="grid gap-6 border-t border-ink pt-10 md:grid-cols-12">
        <p className="label md:col-span-3">Received</p>
        <div className="md:col-span-9">
        <p tabIndex={-1} ref={(n) => n?.focus()} className="font-serif text-4xl font-light leading-tight outline-none md:text-6xl">
          Thank you. <em>{sent}</em> is on the list.
        </p>
        <p className="mt-6 max-w-xl font-serif text-xl leading-snug">
          Before it appears on the map, it will be looked up by name in OpenStreetMap and checked against its district.
          If it cannot be verified, it will not be added.
        </p>
        <div className="mt-10 flex gap-8">
          <button type="button" className="label link-line" onClick={() => setSent(null)}>
            Suggest another
          </button>
          <Link href="/" className="label link-line">
            Back to the map
          </Link>
        </div>
        </div>
      </div>
    );
  }

  const Row = ({ id, label, hint, children }: { id: keyof Errors; label: string; hint?: string; children: React.ReactNode }) => (
    <div className="grid gap-3 border-t border-ink py-8 md:grid-cols-12">
      <label htmlFor={id} className="label md:col-span-3">
        {label}
      </label>
      <div className="md:col-span-9">
        {children}
        {hint && !errors[id] && <p className="label mt-3">{hint}</p>}
        {errors[id] && (
          <p id={`${id}-error`} className="label mt-3">
            ↳ {errors[id]}
          </p>
        )}
      </div>
    </div>
  );

  const aria = (id: keyof Errors) => ({
    "aria-invalid": Boolean(errors[id]) || undefined,
    "aria-describedby": errors[id] ? `${id}-error` : undefined,
  });

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="border-b border-ink">
      {Row({
        id: "name",
        label: "Place name",
        children: <input id="name" name="name" type="text" autoComplete="off" required className={field} {...aria("name")} />,
      })}
      {Row({
        id: "district",
        label: "District",
        children: (
          <select id="district" name="district" required defaultValue="" className={`${field} cursor-pointer appearance-none rounded-none`} {...aria("district")}>
            <option value="" disabled>
              Choose a district
            </option>
            {districts.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        ),
      })}
      {Row({
        id: "location",
        label: "Where exactly",
        hint: "An OpenStreetMap link to the place, or its coordinates.",
        children: <input id="location" name="location" type="text" inputMode="url" required className={field} {...aria("location")} />,
      })}
      {Row({
        id: "why",
        label: "Why it matters",
        hint: "Only what you know is true. Facts will be checked against a source.",
        children: <textarea id="why" name="why" rows={4} required className={`${field} resize-none`} {...aria("why")} />,
      })}
      {Row({
        id: "source",
        label: "Source, optional",
        hint: "A link where the facts can be read.",
        children: <input id="source" name="source" type="url" className={field} {...aria("source")} />,
      })}
      {Row({
        id: "email",
        label: "Your email, optional",
        hint: "Only if you would like a reply. It is never published.",
        children: <input id="email" name="email" type="email" autoComplete="email" className={field} {...aria("email")} />,
      })}
      <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div className="flex flex-wrap items-center justify-between gap-6 border-t border-ink py-8">
        <p role="status" aria-live="polite" className="label">
          {status === "failed"
            ? "↳ It could not be sent. Please try again in a moment."
            : status === "sending"
              ? "Sending"
              : <span className="hidden md:inline">Nothing is published before it is verified.</span>}
        </p>
        <button
          type="submit"
          disabled={status === "sending"}
          className="group label flex items-center gap-4 border border-ink px-6 py-4 transition-colors duration-300 hover:bg-ink hover:text-paper focus-visible:bg-ink focus-visible:text-paper disabled:cursor-wait"
        >
          {status === "sending" ? "Sending" : "Send suggestion"}{" "}
          <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">→</span>
        </button>
      </div>
    </form>
  );
}
