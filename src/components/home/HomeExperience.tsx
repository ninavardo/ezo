"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { MapDistrict } from "@/lib/data";
import { useCapabilities } from "@/lib/useMedia";
import { TbilisiMap } from "./TbilisiMap";

gsap.registerPlugin(ScrollTrigger);

const LETTERS = ["e", "z", "o"];

// Fallback for browsers without `text-box`: shift the word so the visual
// centre of its glyphs, not its line box, sits on the viewport centre.
function opticalOffset(el: HTMLElement) {
  if (CSS.supports("text-box", "trim-both ex alphabetic")) return 0;
  const cs = getComputedStyle(el);
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = ctx.measureText("ezo");
  const size = parseFloat(cs.fontSize);
  const baseline = (size - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
  const glyphCentre = baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  return size / 2 - glyphCentre;
}

export function HomeExperience({ districts }: { districts: MapDistrict[] }) {
  const caps = useCapabilities();
  const stage = useRef<HTMLElement>(null);
  const word = useRef<HTMLHeadingElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const mapLayer = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const [drawn, setDrawn] = useState(false);

  // Until we know the device, render the full scroll version (same first paint).
  const scrolly = !caps.hydrated || (!caps.reduced && !caps.small);
  const interactive = scrolly ? drawn : Boolean(svg);

  // Phase 2: the word arrives letter by letter.
  useEffect(() => {
    const el = word.current;
    if (!caps.hydrated || !el) return;
    const fix = () => (el.style.translate = `0 ${opticalOffset(el)}px`);
    document.fonts.ready.then(fix);
    window.addEventListener("resize", fix);
    const letters = el.querySelectorAll("[data-letter]");
    if (caps.reduced) {
      gsap.set(letters, { y: 0, yPercent: 0, rotate: 0 });
      gsap.set(hint.current, { opacity: 1 });
      return () => window.removeEventListener("resize", fix);
    }
    const tl = gsap.timeline({ delay: 0.2 });
    tl.fromTo(letters, { y: 0, yPercent: 118, rotate: 8 }, { y: 0, yPercent: 0, rotate: 0, duration: 1.5, ease: "expo.out", stagger: 0.18 })
      .fromTo(hint.current, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1, ease: "power2.out" }, "-=0.7");
    return () => {
      tl.kill();
      window.removeEventListener("resize", fix);
    };
  }, [caps.hydrated, caps.reduced]);

  // Phase 5: scroll draws the streets, the camera moves in, the map settles.
  useEffect(() => {
    if (!svg || !scrolly || !caps.hydrated) return;
    const host = svg.parentElement!;
    const ctx = gsap.context(() => {
      const ink = (sel: string) => Array.from(svg.querySelectorAll<SVGPathElement>(sel));
      const lines = [...ink(".river"), ...ink(".river-echo"), ...ink(".stream"), ...ink(".road")];
      const centre = [3.6, 4.4];
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: stage.current,
          start: "top top",
          end: "+=300%",
          pin: true,
          scrub: 0.9,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const done = self.progress > 0.985;
            setDrawn(done);
            host.classList.toggle("is-drawing", !done);
          },
        },
      });

      tl.fromTo(word.current, { yPercent: 0, opacity: 1 }, { yPercent: -40, opacity: 0, duration: 0.16, ease: "power2.in" }, 0)
        .to(hint.current, { opacity: 0, duration: 0.06 }, 0)
        .fromTo(mapLayer.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.08 }, 0.1)
        .fromTo(
          camera.current,
          { scale: 0.46, rotate: -7, yPercent: 4 },
          { scale: 1, rotate: 0, yPercent: 0, duration: 0.82, ease: "power2.inOut" },
          0.1,
        );

      for (const path of lines) {
        const len = path.getTotalLength() || 1;
        path.style.strokeDasharray = `${len} ${len}`;
        const isRiver = path.matches(".river, .river-echo, .stream");
        const [cx, cy] = (path.dataset.cell ?? "4-4").split("-").map(Number);
        const dist = Math.hypot(cx - centre[0], cy - centre[1]) / 6;
        const start = isRiver ? 0.1 : 0.18 + Math.min(dist, 1) * 0.32 + (path.matches(".road-minor") ? 0.08 : 0);
        tl.fromTo(path, { strokeDashoffset: len }, { strokeDashoffset: 0, duration: isRiver ? 0.42 : 0.36 }, start);
      }

      tl.fromTo(ink(".border"), { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.015 }, 0.62)
        .fromTo(ink(".district"), { fillOpacity: 0 }, { fillOpacity: 0.55, duration: 0.2, stagger: 0.015 }, 0.7)
        .fromTo(svg.querySelectorAll(".labels path"), { opacity: 0 }, { opacity: 1, duration: 0.12, stagger: 0.01 }, 0.84)
        .to({}, { duration: 0.06 });
    }, stage);

    return () => {
      ctx.revert();
      host.classList.remove("is-drawing");
    };
  }, [svg, scrolly, caps.hydrated]);

  const onReady = useCallback((el: SVGSVGElement) => setSvg(el), []);

  const map = (
    <TbilisiMap districts={districts} interactive={interactive} richReveal={caps.richReveal} onReady={onReady} />
  );

  return (
    <>
      {/* ScrollTrigger moves the pinned section into a spacer; this wrapper keeps that move out of React's sight. */}
      <div>
      <section ref={stage} aria-label="ezo, a map of Tbilisi" className="relative h-svh overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center">
          <h1
            ref={word}
            className="hero-word select-none font-serif font-light leading-none tracking-[-0.045em] text-[clamp(9rem,36vw,40rem)]"
          >
            <span className="sr-only">ezo</span>
            {LETTERS.map((l, i) => (
              <span key={i} aria-hidden="true" data-letter className="hero-letter inline-block will-change-transform">
                {l}
              </span>
            ))}
          </h1>
        </div>

        <p className="label absolute left-[var(--gutter)] top-1/2 hidden -translate-y-1/2 [writing-mode:vertical-rl] md:block">
          Georgian for courtyard
        </p>
        <p className="label absolute right-[var(--gutter)] top-1/2 hidden -translate-y-1/2 rotate-180 [writing-mode:vertical-rl] md:block">
          Tbilisi, 41.7151 N 44.8271 E
        </p>
        <p ref={hint} className="hero-hint label absolute bottom-8 left-1/2 -translate-x-1/2">
          scroll
        </p>

        {scrolly && (
          <div
            ref={mapLayer}
            className="invisible absolute inset-0 flex items-center justify-center bg-paper pt-[var(--nav-h)] pb-10 opacity-0"
          >
            <div
              ref={camera}
              className="w-[min(calc(100vw-2*var(--gutter)),calc((100svh-var(--nav-h)-5rem)*1.364))] origin-center will-change-transform"
            >
              {map}
            </div>
            <div className="label pointer-events-none absolute bottom-6 left-[var(--gutter)] hidden md:block">
              {interactive ? (caps.richReveal ? "Move across a district to uncover its place" : "Tap a district") : "Drawing the city"}
            </div>
            <div className="label pointer-events-none absolute bottom-6 right-[var(--gutter)] hidden md:block">
              Map data, OpenStreetMap contributors
            </div>
          </div>
        )}
      </section>
      </div>

      {!scrolly && (
        <section aria-label="Map of Tbilisi" className="px-[var(--gutter)] pt-10">
          <p className="label mb-6">{caps.richReveal ? "Move across a district to uncover its place" : "Tap a district"}</p>
          {map}
        </section>
      )}
    </>
  );
}
