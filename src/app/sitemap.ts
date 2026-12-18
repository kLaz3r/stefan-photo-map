import type { MetadataRoute } from "next";
import { latestPhoto, photos } from "@/data/photos";
import { absoluteUrl, photoPagePath } from "@/lib/atlas/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const fallbackLastModified = latestPhoto?.date
    ? new Date(latestPhoto.date)
    : new Date();

  return [
    {
      url: absoluteUrl("/"),
      lastModified: fallbackLastModified,
      changeFrequency: "monthly",
      priority: 1,
      images: [absoluteUrl("/og.jpg")],
    },
    {
      url: absoluteUrl("/grid/"),
      lastModified: fallbackLastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...photos.map((photo) => ({
      url: absoluteUrl(photoPagePath(photo.id)),
      lastModified: photo.date ? new Date(photo.date) : fallbackLastModified,
      changeFrequency: "yearly" as const,
      priority: 0.5,
      images: [absoluteUrl(photo.ogImage), absoluteUrl(photo.sources.full)],
    })),
  ];
}
