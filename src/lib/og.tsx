import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };
export const INK = "#0A0A0A";
export const PAPER = "#F5F3EF";

const dir = join(process.cwd(), "src/fonts/og");

export async function ogFonts() {
  const [serif, italic, mono] = await Promise.all([
    readFile(join(dir, "cormorant-garamond-latin-300-normal.woff")),
    readFile(join(dir, "cormorant-garamond-latin-300-italic.woff")),
    readFile(join(dir, "ibm-plex-mono-latin-400-normal.woff")),
  ]);
  return [
    { name: "Serif", data: serif, weight: 300 as const, style: "normal" as const },
    { name: "Serif", data: italic, weight: 300 as const, style: "italic" as const },
    { name: "Mono", data: mono, weight: 400 as const, style: "normal" as const },
  ];
}

export function OgLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: "Mono", fontSize: 18, letterSpacing: 3, textTransform: "uppercase" }}>{children}</div>;
}
