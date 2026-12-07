import type { MetadataRoute } from "next";
import { places } from "@/lib/data";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ezo.example";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: base, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/archive`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/about`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/submit`, changeFrequency: "yearly", priority: 0.3 },
    ...places.map((p) => ({
      url: `${base}/place/${p.slug}`,
      lastModified: p.verifiedAt ?? undefined,
      changeFrequency: "yearly" as const,
      priority: 0.7,
    })),
  ];
}
