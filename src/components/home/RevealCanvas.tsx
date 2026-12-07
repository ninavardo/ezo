"use client";

import { useEffect, useRef } from "react";
import type { MapDistrict } from "@/lib/data";

const INK = "10, 10, 10";
const PAPER = "#F5F3EF";
const VIEW_W = 1000;

type Props = {
  districts: MapDistrict[];
  /** The element the map SVG fills; the canvas mirrors its box. */
  target: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
};

// A graphite brush: thousands of tiny ink specks, dense at the centre.
function makeBrush(radius: number) {
  const c = document.createElement("canvas");
  c.width = c.height = radius * 2;
  const g = c.getContext("2d")!;
  for (let i = 0; i < radius * 70; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = radius * Math.sqrt(-2 * Math.log(Math.random() + 1e-6)) * 0.36;
    if (r > radius) continue;
    const s = 0.8 + Math.random() * 2.2;
    g.fillStyle = `rgba(${INK}, ${0.1 + Math.random() * 0.22})`;
    g.fillRect(radius + Math.cos(a) * r, radius + Math.sin(a) * r, s, s);
  }
  return c;
}

/**
 * The signature effect. The cursor works like a graphite smudge: it wipes
 * the paper of the city map away and uncovers a faint copy of the place map
 * for the district underneath, leaving a soft trail that fades.
 */
export function RevealCanvas({ districts, target, enabled }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = target.current;
    const canvas = canvasRef.current;
    if (!enabled || !el || !canvas) return;
    const ctx = canvas.getContext("2d")!;
    const mask = document.createElement("canvas");
    const mctx = mask.getContext("2d")!;
    const paths = new Map(districts.map((d) => [d.slug, new Path2D(d.d)]));
    const hit = document.createElement("canvas").getContext("2d")!;

    const images = new Map<string, HTMLImageElement>();
    const layers = new Map<string, { canvas: HTMLCanvasElement; x: number; y: number }>();
    const touched = new Map<string, number>();

    let dpr = 1, w = 0, h = 0, scale = 1;
    let brush = makeBrush(64);
    let raf = 0, idle = 0, running = false;
    let last: [number, number] | null = null;
    const queue: [number, number][] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = el.offsetWidth;
      h = el.offsetHeight;
      scale = w / VIEW_W;
      for (const c of [canvas, mask]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      brush = makeBrush(Math.round(Math.max(46, w * 0.055) * dpr));
      layers.clear();
    };

    // Each district gets a pre-rendered layer: paper wash plus its place map,
    // clipped to the district shape. Built once, then only composited.
    const layerFor = (d: MapDistrict) => {
      const cached = layers.get(d.slug);
      if (cached) return cached;
      const img = d.place ? images.get(d.slug) : null;
      if (d.place && (!img || !img.complete)) return null;
      const [x0, y0, x1, y1] = d.bbox;
      const k = scale * dpr;
      const lc = document.createElement("canvas");
      lc.width = Math.max(1, Math.ceil((x1 - x0) * k));
      lc.height = Math.max(1, Math.ceil((y1 - y0) * k));
      const g = lc.getContext("2d")!;
      g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
      g.clip(paths.get(d.slug)!);
      g.fillStyle = PAPER;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (img && d.place) {
        const size = Math.max(x1 - x0, y1 - y0, 160) * 1.05;
        const [px, py] = d.place.at;
        g.globalAlpha = 0.58;
        g.drawImage(img, px - size / 2, py - size / 2, size, size);
      }
      const layer = { canvas: lc, x: x0 * k, y: y0 * k };
      layers.set(d.slug, layer);
      return layer;
    };

    const load = (d: MapDistrict) => {
      if (!d.place || images.has(d.slug)) return;
      const img = new Image();
      img.decoding = "async";
      img.src = `/places/${d.place.slug}.svg`;
      img.onload = () => layers.delete(d.slug);
      images.set(d.slug, img);
    };

    const districtAt = (x: number, y: number) => {
      const vx = x / scale, vy = y / scale;
      for (const d of districts) if (hit.isPointInPath(paths.get(d.slug)!, vx, vy)) return d;
      return null;
    };

    const stamp = (x: number, y: number) => {
      const r = brush.width / 2;
      mctx.drawImage(brush, x * dpr - r, y * dpr - r);
    };

    let tick = 0;
    const frame = () => {
      // Fade the trail. Larger steps every fourth frame, because tiny
      // per-frame steps get stuck on 8-bit alpha rounding.
      if (++tick % 4 === 0) {
        mctx.globalCompositeOperation = "destination-out";
        mctx.fillStyle = "rgba(0,0,0,0.085)";
        mctx.fillRect(0, 0, mask.width, mask.height);
      }
      mctx.globalCompositeOperation = "source-over";

      // Lay new graphite along the pointer path.
      while (queue.length) {
        const [x, y] = queue.shift()!;
        if (last) {
          const dist = Math.hypot(x - last[0], y - last[1]);
          const step = Math.max(3, brush.width / dpr / 7);
          for (let s = step; s < dist; s += step) {
            stamp(last[0] + ((x - last[0]) * s) / dist, last[1] + ((y - last[1]) * s) / dist);
          }
        }
        stamp(x, y);
        last = [x, y];
        const d = districtAt(x, y);
        if (d) {
          load(d);
          touched.set(d.slug, performance.now());
        }
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const now = performance.now();
      for (const d of districts) {
        const t = touched.get(d.slug);
        if (!t || now - t > 4000) continue;
        const layer = layerFor(d);
        if (layer) ctx.drawImage(layer.canvas, layer.x, layer.y);
      }
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask, 0, 0);
      // A faint graphite haze where the paper was rubbed.
      ctx.globalCompositeOperation = "destination-over";
      ctx.globalAlpha = 0.07;
      ctx.drawImage(mask, 0, 0);

      idle++;
      if (idle < 260) raf = requestAnimationFrame(frame);
      else {
        running = false;
        mctx.clearRect(0, 0, mask.width, mask.height);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const rect = el.getBoundingClientRect();
      const x = ((e.clientX - rect.left) * w) / rect.width;
      const y = ((e.clientY - rect.top) * h) / rect.height;
      queue.push([x, y]);
      idle = 0;
      if (!running) {
        running = true;
        raf = requestAnimationFrame(frame);
      }
    };
    const onLeave = () => {
      last = null;
    };
    const onEnter = () => districts.forEach(load);

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    el.addEventListener("pointerenter", onEnter, { once: true });
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [districts, target, enabled]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0" />;
}
