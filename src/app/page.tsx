import type { Metadata } from "next";
import Link from "next/link";
import { AtlasExperience } from "@/components/atlas/AtlasExperience";
import { photos, latestPhoto, featuredPhotos } from "@/data/photos";
import { buildAtlasLayout } from "@/lib/atlas/layout";
import {
  cameraExif,
  compactExif,
  formatDimensions,
} from "@/lib/atlas/format";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://stefan-photo-map.vercel.app";

export const metadata: Metadata = {
  title: "Photography",
  description:
    "A chronological atlas of photographs by Stefan Nasturas. Pan, zoom, and follow the light through time.",
  openGraph: latestPhoto
    ? {
        images: [
          {
            url: "/og.jpg",
            width: 1200,
            height: 630,
            alt: latestPhoto.alt,
          },
        ],
      }
    : undefined,
  alternates: {
    canonical: "/",
  },
};

function EmptyState() {
  return (
    <main className="empty-state">
      <div className="empty-state-inner">
        <p className="empty-state-kicker">Stefan Nasturas / Photography</p>
        <h1>
          A map of <em className="text-brass">light</em>.
        </h1>
        <p>
          The atlas is being prepared. The photographic index is available in
          the meantime.
        </p>
        <Link
          href="/grid"
          className="mt-7 inline-block border border-paper/20 px-5 py-2.5 text-[0.56rem] uppercase tracking-[0.2em] text-paper/75 transition-colors hover:border-brass hover:text-brass"
        >
          Open the index
        </Link>
      </div>
    </main>
  );
}

export default function Home() {
  if (photos.length === 0) {
    return <EmptyState />;
  }

  const layout = buildAtlasLayout(photos);
  const jsonLdPhotos = (
    featuredPhotos.length >= 3 ? featuredPhotos : photos
  )
    .slice(-24)
    .reverse();
  const galleryJsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    name: "Stefan Nasturas — Photography",
    url: siteUrl,
    image: jsonLdPhotos.map((photo) => ({
      "@type": "ImageObject",
      contentUrl: `${siteUrl}${photo.sources.full}`,
      thumbnailUrl: `${siteUrl}${photo.sources.medium}`,
      name: photo.title ?? photo.alt,
      description: [photo.dateLabel, cameraExif(photo), compactExif(photo)]
        .filter(Boolean)
        .join(" · "),
      width: photo.width,
      height: photo.height,
      datePublished: photo.date ?? undefined,
    })),
  };

  return (
    <>
      <main>
        <h1 className="sr-only">Stefan Nasturas — Photography Atlas</h1>
        <AtlasExperience layout={layout} />

        <ul className="sr-only" aria-label="Photograph index">
          {photos.map((photo) => (
            <li key={photo.id}>
              <a
                href={`/#photo/${encodeURIComponent(photo.id)}`}
                aria-label={`Open ${photo.alt}, ${photo.dateLabel}`}
              >
                {`${photo.alt} — ${photo.dateLabel}; ${cameraExif(photo) || "camera unknown"}; ${
                  compactExif(photo) || "settings unavailable"
                }; ${formatDimensions(photo.width, photo.height)}.`}
              </a>
            </li>
          ))}
        </ul>
      </main>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(galleryJsonLd).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
