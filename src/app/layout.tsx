import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ViewTransition } from "react";
import { Nav } from "@/components/Nav";
import { SmoothScroll } from "@/components/SmoothScroll";
import "./globals.css";

const display = localFont({
  variable: "--font-display",
  display: "swap",
  src: [
    { path: "../fonts/cormorant-garamond-latin-300-normal.woff2", weight: "300", style: "normal" },
    { path: "../fonts/cormorant-garamond-latin-300-italic.woff2", weight: "300", style: "italic" },
    { path: "../fonts/cormorant-garamond-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/cormorant-garamond-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../fonts/cormorant-garamond-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/cormorant-garamond-latin-500-italic.woff2", weight: "500", style: "italic" },
  ],
});

const label = localFont({
  variable: "--font-label",
  display: "swap",
  src: [
    { path: "../fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
});

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ezo.example";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: "ezo",
    template: "%s · ezo",
  },
  description:
    "ezo, Georgian for courtyard, is a hand-inked black and white map of Tbilisi. Each district reveals one real, verified, non-touristy place.",
  openGraph: {
    type: "website",
    siteName: "ezo",
    title: "ezo",
    description: "Ten districts, ten quiet places, every one verified in OpenStreetMap.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#F5F3EF",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${label.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        <a href="#main" className="label sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-paper focus:p-2">
          Skip to content
        </a>
        <SmoothScroll />
        <Nav />
        <ViewTransition default="page">
          <main id="main">{children}</main>
        </ViewTransition>
        <div className="grain" aria-hidden="true" />
      </body>
    </html>
  );
}
