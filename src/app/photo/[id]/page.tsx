import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { photoById, photos } from "@/data/photos";
import {
  cameraExif,
  formatDimensions,
  fullExif,
} from "@/lib/atlas/format";
import {
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
  photoDescription,
  photoPagePath,
  photoTitle,
} from "@/lib/atlas/seo";

type Props = {
  params: Promise<{ id: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return photos.map((photo) => ({ id: photo.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const photo = photoById.get(id);
  if (!photo) {
    return {
      title: "Photograph not found",
      robots: { index: false, follow: false },
    };
  }

  const title = photoTitle(photo);
  const description = photoDescription(photo);
  const canonical = absoluteUrl(photoPagePath(photo.id));
  const socialTitle = `${title} — ${SITE_NAME}`;

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: SITE_NAME,
      title: socialTitle,
      description,
      url: canonical,
      images: [
        {
          url: photo.ogImage,
          width: 1200,
          height: 630,
          alt: photo.alt,
          type: "image/jpeg",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [
        {
          url: photo.ogImage,
          width: 1200,
          height: 630,
          alt: photo.alt,
        },
      ],
    },
  };
}

export default async function PhotoPage({ params }: Props) {
  const { id } = await params;
  const photo = photoById.get(id);
  if (!photo) notFound();

  const index = photos.findIndex((item) => item.id === photo.id);
  const previous = index > 0 ? photos[index - 1] : null;
  const next = index >= 0 && index < photos.length - 1 ? photos[index + 1] : null;

  const pageUrl = absoluteUrl(photoPagePath(photo.id));
  const person = {
    "@type": "Person",
    name: "Stefan Nasturas",
    url: SITE_URL,
  };
  const imageJsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    "@id": `${pageUrl}#image`,
    contentUrl: absoluteUrl(photo.sources.full),
    thumbnailUrl: absoluteUrl(photo.sources.medium),
    url: pageUrl,
    name: photoTitle(photo),
    description: photoDescription(photo),
    caption: photoTitle(photo),
    width: photo.width,
    height: photo.height,
    encodingFormat: "image/webp",
    datePublished: photo.date ?? undefined,
    dateCreated: photo.date ?? undefined,
    author: person,
    creator: person,
    copyrightHolder: person,
    creditText: "Stefan Nasturas",
    copyrightYear: photo.year ?? undefined,
    isPartOf: {
      "@type": "ImageGallery",
      "@id": `${SITE_URL}/#gallery`,
      name: `${SITE_NAME} — Photographic Atlas`,
      url: `${SITE_URL}/`,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": pageUrl,
    },
  };

  return (
    <main className="photo-page">
      <header className="photo-header">
        <div>
          <p>Stefan Nasturas / Photography</p>
          <h1>{photoTitle(photo)}</h1>
        </div>
        <nav aria-label="Photo navigation">
          <Link href="/">Atlas ↑</Link>
          <Link href="/grid/">Index</Link>
          <ThemeToggle />
        </nav>
      </header>

      <figure className="photo-figure">
        <a
          href={photo.sources.full}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${photo.alt} at full size`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.sources.large}
            srcSet={[
              `${photo.sources.thumb} ${Math.min(256, photo.width)}w`,
              `${photo.sources.medium} ${Math.min(768, photo.width)}w`,
              `${photo.sources.large} ${Math.min(1536, photo.width)}w`,
              `${photo.sources.full} ${photo.width}w`,
            ].join(", ")}
            sizes="(min-width: 1100px) 1040px, 100vw"
            width={photo.width}
            height={photo.height}
            alt={photo.alt}
            fetchPriority="high"
            decoding="async"
          />
        </a>
        <figcaption className="photo-caption">
          <div className="photo-caption-kicker">
            <span>{photo.dateLabel}</span>
            <span>No. {String(index + 1).padStart(3, "0")}</span>
          </div>
          <p className="photo-caption-line">
            <strong>{cameraExif(photo) || "Camera unknown"}</strong>
            {photo.exif.lens ? ` · ${photo.exif.lens}` : ""}
          </p>
          <p className="photo-caption-line">
            {fullExif(photo) || "Settings unavailable"}
          </p>
          <p className="photo-caption-line photo-caption-line--secondary">
            {formatDimensions(photo.width, photo.height)}
          </p>
        </figcaption>
      </figure>

      <nav className="photo-pagination" aria-label="Adjacent photographs">
        {previous ? (
          <Link href={`/photo/${previous.id}/`}>← Previous frame</Link>
        ) : (
          <span />
        )}
        <Link href={`/#photo/${encodeURIComponent(photo.id)}`}>
          Open in atlas
        </Link>
        {next ? (
          <Link href={`/photo/${next.id}/`}>Next frame →</Link>
        ) : (
          <span />
        )}
      </nav>

      <footer className="grid-footer">
        <Link href="/grid/">Return to the index</Link>
      </footer>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(imageJsonLd).replace(/</g, "\\u003c"),
        }}
      />
    </main>
  );
}
