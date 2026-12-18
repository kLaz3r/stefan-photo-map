"use client";

import { useEffect, useMemo, useRef } from "react";
import Lightbox, { type ControllerRef } from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Share from "yet-another-react-lightbox/plugins/share";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import type { Photo } from "@/types/photo";
import {
  cameraExif,
  formatAperture,
  formatDimensions,
  formatExposureCompensation,
  formatFocalLength,
  formatShutter,
} from "@/lib/atlas/format";

type Props = {
  photos: Photo[];
  index: number;
  open: boolean;
  onClose: () => void;
  onView: (index: number) => void;
};

function IconArrow({ direction }: { direction: "prev" | "next" }) {
  return (
    <svg
      className="yarl__icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={direction === "prev" ? "M14.5 5 7.5 12l7 7" : "M9.5 5l7 7-7 7"}
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconClose() {
  return (
    <svg
      className="yarl__icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6.5 6.5l11 11m0-11-11 11"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconZoom({ direction }: { direction: "in" | "out" }) {
  return (
    <svg
      className="yarl__icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="10.75"
        cy="10.75"
        r="5.75"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <path
        d="m15 15 4.25 4.25"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d={
          direction === "in"
            ? "M8.25 10.75h5m-2.5-2.5v5"
            : "M8.25 10.75h5"
        }
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconShare() {
  return (
    <svg
      className="yarl__icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 15V4m0 0L8.5 7.5M12 4l3.5 3.5M5.5 13.5v4.75c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25V13.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GalleryLightbox({
  photos,
  index,
  open,
  onClose,
  onView,
}: Props) {
  const controllerRef = useRef<ControllerRef>(null);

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
    () =>
      new Map(
        photos.map((photo, photoIndex) => [
          photo.sources.full,
          { photo, index: photoIndex },
        ]),
      ),
    [photos],
  );

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const controller = controllerRef.current;
      if (!controller) return;

      if (event.key === "Home" && index > 0) {
        event.preventDefault();
        controller.prev({ count: index });
      } else if (event.key === "End" && index < photos.length - 1) {
        event.preventDefault();
        controller.next({ count: photos.length - 1 - index });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [index, open, photos.length]);

  return (
    <Lightbox
      open={open}
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom, Counter, Share]}
      controller={{ ref: controllerRef }}
      carousel={{ imageFit: "contain", padding: 0, spacing: "12%" }}
      animation={{
        fade: 420,
        swipe: 480,
        navigation: 420,
        zoom: 380,
        easing: {
          fade: "cubic-bezier(0.22, 1, 0.36, 1)",
          swipe: "cubic-bezier(0.22, 1, 0.36, 1)",
          navigation: "cubic-bezier(0.22, 1, 0.36, 1)",
        },
      }}
      zoom={{ maxZoom: 6, scrollToZoom: true }}
      counter={{ separator: "/" }}
      on={{
        view: ({ index: currentIndex }) => onView(currentIndex),
      }}
      render={{
        iconPrev: () => <IconArrow direction="prev" />,
        iconNext: () => <IconArrow direction="next" />,
        iconClose: () => <IconClose />,
        iconZoomIn: () => <IconZoom direction="in" />,
        iconZoomOut: () => <IconZoom direction="out" />,
        iconShare: () => <IconShare />,
        controls: () => (
          <div className="lightbox-shortcuts" aria-hidden="true">
            <span>
              <kbd>←</kbd>
              <kbd>→</kbd> Browse
            </span>
            <span>
              <kbd>+</kbd>
              <kbd>−</kbd> Zoom
            </span>
            <span>
              <kbd>Esc</kbd> Close
            </span>
          </div>
        ),
        slideFooter: ({ slide }) => {
          const item = bySource.get(slide.src);
          if (!item) return undefined;

          const { photo, index: photoIndex } = item;
          const settings = [
            {
              label: "Aperture",
              value: formatAperture(photo.exif.aperture),
            },
            {
              label: "Shutter",
              value: formatShutter(photo.exif.shutter),
            },
            {
              label: "ISO",
              value: photo.exif.iso
                ? String(Math.round(photo.exif.iso))
                : null,
            },
            {
              label: "Focal",
              value: formatFocalLength(photo.exif),
            },
            {
              label: "Exposure",
              value: formatExposureCompensation(
                photo.exif.exposureCompensation,
              ),
            },
          ].filter(
            (setting): setting is { label: string; value: string } =>
              Boolean(setting.value),
          );

          return (
            <div className="lightbox-meta">
              <div className="lightbox-meta-kicker">
                <span>{photo.dateLabel}</span>
                <span>
                  No. {String(photoIndex + 1).padStart(3, "0")}
                </span>
              </div>
              {photo.title ? (
                <h2 className="lightbox-meta-title">{photo.title}</h2>
              ) : null}
              <p className="lightbox-meta-camera">
                {cameraExif(photo) || "Camera unknown"}
                {photo.exif.lens ? (
                  <span className="lightbox-meta-lens">
                    {" · "}
                    {photo.exif.lens}
                  </span>
                ) : null}
              </p>
              {settings.length > 0 ? (
                <dl className="lightbox-meta-exif">
                  {settings.map((setting) => (
                    <div key={setting.label} className="lightbox-meta-exif-item">
                      <dt>{setting.label}</dt>
                      <dd>{setting.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <p className="lightbox-meta-dimensions">
                {formatDimensions(photo.width, photo.height)}
              </p>
            </div>
          );
        },
      }}
    />
  );
}
