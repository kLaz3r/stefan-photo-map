import type { Metadata } from "next";
import Link from "next/link";
import { AtlasExperience } from "@/components/atlas/AtlasExperience";
import { photos, featuredPhotos } from "@/data/photos";
import { buildAtlasLayout } from "@/lib/atlas/layout";
import {
  cameraExif,
  compactExif,
  formatDimensions,
} from "@/lib/atlas/format";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  absoluteUrl,
  photoPagePath,
  photoTitle,
} from "@/lib/atlas/seo";

export const metadata: Metadata = {
  title: "Photographic Atlas",
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: absoluteUrl("/"),
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: absoluteUrl("/"),
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og.jpg",
        width: 1200,
        height: 630,
        alt: "Photographic atlas by Stefan Nasturas",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og.jpg"],
  },
};

function EmptyState() {
  return (
    <main className="empty-state">
      <div className="empty-state-inner">
        <p className="empty-state-kicker">Stefan Nasturas / Photography</p>
        <h1>
          A map of <em>light</em>.
        </h1>
        <p>
          The atlas is being prepared. The photographic index is available in
          the meantime.
        </p>
        <Link
          href="/grid"
          className="mt-8 inline-block bg-paper/[0.06] px-5 py-2.5 text-[0.56rem] uppercase tracking-[0.2em] text-paper/75 transition-colors hover:bg-paper/10 hover:text-paper"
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
  const siteUrl = absoluteUrl("/");
  const person = {
    "@type": "Person",
    name: "Stefan Nasturas",
    url: siteUrl,
  };
  const galleryJsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    "@id": `${siteUrl}#gallery`,
    name: `${SITE_NAME} — Photographic Atlas`,
    url: siteUrl,
    description: SITE_DESCRIPTION,
    creator: person,
    author: person,
    image: jsonLdPhotos.map((photo) => ({
      "@type": "ImageObject",
      "@id": `${absoluteUrl(photoPagePath(photo.id))}#image`,
      contentUrl: absoluteUrl(photo.sources.full),
      thumbnailUrl: absoluteUrl(photo.sources.medium),
      url: absoluteUrl(photoPagePath(photo.id)),
      name: photoTitle(photo),
      description: photo.alt,
      caption: photoTitle(photo),
      width: photo.width,
      height: photo.height,
      encodingFormat: "image/webp",
      datePublished: photo.date ?? undefined,
      dateCreated: photo.date ?? undefined,
      creator: person,
      author: person,
      copyrightHolder: person,
      creditText: "Stefan Nasturas",
      isPartOf: { "@id": `${siteUrl}#gallery` },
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
