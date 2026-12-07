"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MapDistrict } from "@/lib/data";
import { RevealCanvas } from "./RevealCanvas";

type Props = {
  districts: MapDistrict[];
  interactive: boolean;
  richReveal: boolean;
  onReady?: (svg: SVGSVGElement) => void;
  className?: string;
};

type Hover = { slug: string; x: number; y: number } | null;

export function TbilisiMap({ districts, interactive, richReveal, onReady, className = "" }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const svgHost = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [hover, setHover] = useState<Hover>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    let cancelled = false;
    fetch("/map/tbilisi.svg")
      .then((r) => r.text())
      .then((text) => {
        const host = svgHost.current;
        if (cancelled || !host) return;
        host.innerHTML = text;
        const svg = host.querySelector("svg")!;
        svg.removeAttribute("width");
        svg.removeAttribute("height");
        svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
        svg.setAttribute("aria-hidden", "true");
        svg.querySelectorAll<SVGElement>(".ink, .labels").forEach((g) => (g.style.pointerEvents = "none"));
        onReadyRef.current?.(svg);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const host = svgHost.current;
    if (!host) return;
    host.querySelectorAll(".district").forEach((p) => {
      const slug = (p as SVGElement).dataset.district;
      p.classList.toggle("is-active", slug === (hover?.slug ?? selected));
    });
  }, [hover, selected]);

  const districtFrom = (e: React.PointerEvent | React.MouseEvent) =>
    (e.target as Element).closest<SVGElement>("[data-district]")?.dataset.district ?? null;

  const byslug = (slug: string | null) => districts.find((d) => d.slug === slug) ?? null;

  const onPointerMove = (e: React.PointerEvent) => {
    if (!interactive || e.pointerType === "touch") return;
    const slug = districtFrom(e);
    const rect = boxRef.current!.getBoundingClientRect();
    setHover(slug ? { slug, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
  };

  const onClick = (e: React.MouseEvent) => {
    if (!interactive) return;
    const d = byslug(districtFrom(e));
    if (!d) return;
    // Mouse users go straight to the place; touch users get a preview first.
    if (richReveal && d.place) router.push(`/place/${d.place.slug}`);
    else setSelected(d.slug === selected ? null : d.slug);
  };

  const hovered = byslug(hover?.slug ?? null);
  const picked = byslug(selected);

  return (
    <div className={`relative ${className}`}>
      <div
        ref={boxRef}
        className={`tbilisi-map relative aspect-[1000/733] w-full ${interactive ? "" : "pointer-events-none"}`}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        onClick={onClick}
      >
        <div ref={svgHost} className="ink-svg absolute inset-0" />
        <RevealCanvas districts={districts} target={boxRef} enabled={interactive && richReveal} />

        {hovered && hover && (
          <div
            className="pointer-events-none absolute z-10 whitespace-nowrap border border-ink bg-paper px-3 py-2"
            style={{ left: hover.x + 18, top: hover.y + 18 }}
            role="status"
          >
            <p className="label">{hovered.name}</p>
            <p className="font-serif text-lg italic leading-tight">
              {hovered.place ? hovered.place.name : "Coming soon"}
            </p>
          </div>
        )}
      </div>

      {picked && !richReveal && (
        <div className="mt-6 border-t border-ink pt-5 md:absolute md:bottom-0 md:right-0 md:mt-0 md:w-72 md:border md:bg-paper md:p-4">
          <div className="flex items-baseline justify-between">
            <p className="label">{picked.name}</p>
            <button type="button" className="label link-line" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          {picked.place ? (
            <Link href={`/place/${picked.place.slug}`} className="group mt-3 block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={picked.slug}
                src={`/places/${picked.place.slug}.svg`}
                alt={`Hand-inked plan of ${picked.place.name}`}
                className="aspect-square w-full border border-ink object-cover [animation:fade-in_0.8s_ease_both]"
              />
              <span className="mt-3 block font-serif text-2xl italic leading-tight">{picked.place.name}</span>
              <span className="label link-line mt-1 inline-block">Open the place</span>
            </Link>
          ) : (
            <p className="mt-3 font-serif text-2xl italic">Coming soon</p>
          )}
        </div>
      )}
    </div>
  );
}
