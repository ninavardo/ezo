"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";

type Props = {
  slug: string;
  name: string;
  children: React.ReactNode;
};

/**
 * Injects the place map, draws it in line by line, then reveals the text
 * (any element inside `children` marked with data-reveal).
 */
export function PlaceDrawing({ slug, name, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    const scope = root.current;
    if (!el || !scope) return;
    let cancelled = false;
    let ctx: gsap.Context | undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const texts = scope.querySelectorAll("[data-reveal]");

    fetch(`/places/${slug}.svg`)
      .then((r) => r.text())
      .then((text) => {
        if (cancelled) return;
        el.innerHTML = text;
        const svg = el.querySelector("svg")!;
        svg.removeAttribute("width");
        svg.removeAttribute("height");
        svg.setAttribute("aria-hidden", "true");

        if (reduced) {
          gsap.set([svg, ...texts], { opacity: 1, y: 0 });
          return;
        }

        ctx = gsap.context(() => {
          const q = <T extends Element>(sel: string) => Array.from(svg.querySelectorAll<T>(sel));
          const centre = 400;
          const byDistance = <T extends SVGGraphicsElement>(els: T[]) =>
            els
              .map((p) => {
                const b = p.getBBox();
                return { p, d: Math.hypot(b.x + b.width / 2 - centre, b.y + b.height / 2 - centre) };
              })
              .sort((a, b) => a.d - b.d)
              .map((x) => x.p);

          const lines = (els: SVGPathElement[]) =>
            els.forEach((p) => {
              const len = p.getTotalLength() || 1;
              gsap.set(p, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len });
            });

          const frame = q<SVGPathElement>(".pm-frame > path:first-child");
          const roads = q<SVGPathElement>(".pm-roads .casing path");
          const outlines = byDistance(q<SVGPathElement>(".pm-buildings .o"));
          const hatching = byDistance(q<SVGPathElement>(".pm-buildings .h"));
          const target = q<SVGPathElement>(".pm-target .o");
          lines([...frame, ...roads, ...outlines, ...target]);

          el.classList.add("is-drawing");
          const tl = gsap.timeline({
            defaults: { ease: "power2.inOut" },
            onComplete: () => el.classList.remove("is-drawing"),
          });
          tl.set(svg, { opacity: 1 })
            .from(q(".pm-frame > path:not(:first-child)"), { opacity: 0, duration: 0.6 }, 0)
            .to(frame, { strokeDashoffset: 0, duration: 1.4 }, 0)
            .to(roads, { strokeDashoffset: 0, duration: 1.6, stagger: 0.04 }, 0.2)
            .from(q(".pm-ground > *, .pm-roads .paths"), { opacity: 0, duration: 1.2, stagger: 0.02 }, 0.5)
            .to(outlines, { strokeDashoffset: 0, duration: 0.9, stagger: { amount: 1.6 } }, 0.5)
            .from(hatching, { opacity: 0, duration: 0.5, stagger: { amount: 1.6 } }, 0.9)
            .from(q(".pm-trees"), { opacity: 0, duration: 1 }, 1.6)
            .to(target, { strokeDashoffset: 0, duration: 1.1, ease: "power3.inOut" }, 2.1)
            .from(q(".pm-target .h"), { opacity: 0, duration: 0.6 }, 2.6)
            .from(q(".pm-labels > *"), { opacity: 0, y: 4, duration: 0.6, stagger: 0.08 }, 2.8)
            .to(texts, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.09 }, 2.2);
        }, el);
      })
      .catch(() => gsap.set(texts, { opacity: 1, y: 0 }));

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [slug]);

  return (
    <div ref={root} className="grid gap-12 md:grid-cols-12 md:gap-8">
      <figure className="md:col-span-7">
        <div
          ref={host}
          role="img"
          aria-label={`Hand-inked plan of ${name} and the streets around it, drawn from OpenStreetMap data`}
          className="ink-svg aspect-square w-full border border-ink [&_svg]:opacity-0"
        />
        <figcaption className="label mt-3">Plan drawn from OpenStreetMap</figcaption>
      </figure>
      <div className="md:col-span-4 md:col-start-9">{children}</div>
    </div>
  );
}
