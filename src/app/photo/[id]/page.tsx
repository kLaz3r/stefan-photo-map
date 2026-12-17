import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { photoById, photos } from "@/data/photos";
import {
  cameraExif,
  formatDimensions,
  fullExif,
} from "@/lib/atlas/format";

type Props = {
  params: Promise<{ id: string }>;
};

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://stefan-photo-map.vercel.app";

export const dynamicParams = false;

export function generateStaticParams() {
  return photos.map((photo) => ({ id: photo.id }));
}

function descriptionFor(photo: (typeof photos)[number]) {
  return [
    photo.title ?? photo.alt,
    photo.dateLabel,
    cameraExif(photo),
    fullExif(photo),
  ]
    .filter(Boolean)
    .join(" · ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const photo = photoById.get(id);
  if (!photo) return { title: "Photograph not found" };

  const title = photo.title ?? photo.dateLabel;
  const description = descriptionFor(photo);

  return {
    title,
    description,
    alternates: {
      canonical: `/photo/${photo.id}/`,
    },
    openGraph: {
      type: "website",
      title: `${title} — Stefan Nasturas`,
      description,
      url: `/photo/${photo.id}/`,
      images: [
        {
          url: photo.sources.full,
          width: photo.width,
          height: photo.height,
          alt: photo.alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — Stefan Nasturas`,
      description,
      images: [photo.sources.full],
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

  const imageJsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    contentUrl: `${siteUrl}${photo.sources.full}`,
    thumbnailUrl: `${siteUrl}${photo.sources.medium}`,
    name: photo.title ?? photo.alt,
    description: descriptionFor(photo),
    width: photo.width,
    height: photo.height,
    datePublished: photo.date ?? undefined,
    author: {
      "@type": "Person",
      name: "Stefan Nasturas",
    },
    url: `${siteUrl}/photo/${photo.id}/`,
  };

  return (
    <main className="photo-page">
      <header className="photo-header">
        <div>
          <p>Stefan Nasturas / Photography</p>
          <h1>{photo.title ?? photo.dateLabel}</h1>
        </div>
        <nav aria-label="Photo navigation">
          <Link href="/">Atlas ↑</Link>
          <Link href="/grid/">Index</Link>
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
