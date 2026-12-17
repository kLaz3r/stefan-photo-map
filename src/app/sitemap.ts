import type { MetadataRoute } from "next";
import { latestPhoto, photos } from "@/data/photos";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://stefan-photo-map.vercel.app";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const fallbackLastModified = latestPhoto?.date
    ? new Date(latestPhoto.date)
    : new Date();

  return [
    {
      url: `${siteUrl}/`,
      lastModified: fallbackLastModified,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${siteUrl}/grid/`,
      lastModified: fallbackLastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...photos.map((photo) => ({
      url: `${siteUrl}/photo/${encodeURIComponent(photo.id)}/`,
      lastModified: photo.date ? new Date(photo.date) : fallbackLastModified,
      changeFrequency: "yearly" as const,
      priority: 0.5,
    })),
  ];
}
