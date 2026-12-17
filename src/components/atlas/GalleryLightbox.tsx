"use client";

import { useMemo } from "react";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Share from "yet-another-react-lightbox/plugins/share";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import type { Photo } from "@/types/photo";
import {
  cameraExif,
  formatDimensions,
  fullExif,
} from "@/lib/atlas/format";

type Props = {
  photos: Photo[];
  index: number;
  open: boolean;
  onClose: () => void;
  onView: (index: number) => void;
};

export function GalleryLightbox({
  photos,
  index,
  open,
  onClose,
  onView,
}: Props) {
  const slides = useMemo(
    () =>
      photos.map((photo) => ({
        src: photo.sources.full,
        width: photo.width,
        height: photo.height,
        alt: photo.alt,
        share: true as const,
      })),
    [photos],
  );

  const bySource = useMemo(
    () => new Map(photos.map((photo) => [photo.sources.full, photo])),
    [photos],
  );

  return (
    <Lightbox
      open={open}
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom, Counter, Share]}
      carousel={{ imageFit: "contain", padding: 0 }}
      animation={{ fade: 220, swipe: 320 }}
      zoom={{ maxZoom: 5, scrollToZoom: true }}
      on={{
        view: ({ index: currentIndex }) => onView(currentIndex),
      }}
      render={{
        slideFooter: ({ slide }) => {
          const photo = bySource.get(slide.src);
          if (!photo) return undefined;

          return (
            <div className="lightbox-meta">
              <div className="lightbox-meta-date">{photo.dateLabel}</div>
              {photo.title ? (
                <h2 className="lightbox-meta-title">{photo.title}</h2>
              ) : null}
              <p className="lightbox-meta-line">
                <strong>{cameraExif(photo) || "Camera unknown"}</strong>
                {photo.exif.lens ? ` · ${photo.exif.lens}` : ""}
              </p>
              <p className="lightbox-meta-line">
                {fullExif(photo) || "Settings unavailable"}
              </p>
              <p className="lightbox-meta-line lightbox-meta-line--secondary">
                {formatDimensions(photo.width, photo.height)}
              </p>
            </div>
          );
        },
      }}
    />
  );
}
