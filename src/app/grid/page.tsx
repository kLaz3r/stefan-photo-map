import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { photos } from "@/data/photos";
import {
  cameraExif,
  compactExif,
  formatDimensions,
} from "@/lib/atlas/format";
import { SITE_NAME, absoluteUrl } from "@/lib/atlas/seo";

const gridDescription =
  "The complete photographic index of Stefan Nasturas, in chronological order.";

export const metadata: Metadata = {
  title: "Index",
  description: gridDescription,
  alternates: {
    canonical: absoluteUrl("/grid/"),
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: absoluteUrl("/grid/"),
    siteName: SITE_NAME,
    title: `Index — ${SITE_NAME}`,
    description: gridDescription,
    images: [
      {
        url: "/og.jpg",
        width: 1200,
        height: 630,
        alt: "Photographic index by Stefan Nasturas",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `Index — ${SITE_NAME}`,
    description: gridDescription,
    images: ["/og.jpg"],
  },
};

const sizes = "(min-width: 1480px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";

export default function GridPage() {
  return (
    <main className="grid-shell">
      <header className="grid-header">
        <div>
          <p>Stefan Nasturas / Photography</p>
          <h1>Index</h1>
        </div>
        <div className="page-header-actions">
          <Link href="/">Atlas ↑</Link>
          <ThemeToggle />
        </div>
      </header>

      {photos.length === 0 ? (
        <div className="px-6 py-24 text-sm text-paper/50">
          No photographs are available yet.
        </div>
      ) : (
        <div className="grid-columns">
          {photos.map((photo) => (
            <figure key={photo.id} id={photo.id} className="grid-item">
              <a
                href={photo.sources.full}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${photo.alt} at full size`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.sources.medium}
                  srcSet={[
                    `${photo.sources.thumb} ${Math.min(256, photo.width)}w`,
                    `${photo.sources.medium} ${Math.min(768, photo.width)}w`,
                    `${photo.sources.large} ${Math.min(1536, photo.width)}w`,
                    `${photo.sources.full} ${photo.width}w`,
                  ].join(", ")}
                  sizes={sizes}
                  width={photo.width}
                  height={photo.height}
                  alt={photo.alt}
                  loading="lazy"
                  decoding="async"
                />
              </a>
              <figcaption className="grid-caption">
                <strong>{photo.dateLabel}</strong>
                <span>
                  {cameraExif(photo) || "Camera unknown"}
                  {compactExif(photo) ? ` · ${compactExif(photo)}` : ""}
                  {` · ${formatDimensions(photo.width, photo.height)}`}
                </span>
                <Link
                  href={`/photo/${photo.id}/`}
                  className="grid-permalink"
                  aria-label={`Open details for ${photo.alt}`}
                >
                  Details
                </Link>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <footer className="grid-footer">
        {photos.length} {photos.length === 1 ? "frame" : "frames"} ·{" "}
        <Link href="/" className="transition-colors hover:text-paper">
          Return to the atlas
        </Link>
      </footer>
    </main>
  );
}
