"use client";

import { useEffect, useRef } from "react";
import type { AtlasLayout } from "@/types/photo";
import type { AtlasView } from "@/lib/atlas/camera";
import { cameraExif, compactExif } from "@/lib/atlas/format";
import { MONTH_NAMES } from "@/lib/atlas/timeline";
import { subscribeAtlasViewChange } from "@/lib/atlas/view-events";

type Props = {
  layout: AtlasLayout;
  viewRef: React.MutableRefObject<AtlasView>;
};

export function OverlayLabels({ layout, viewRef }: Props) {
  const chapterRefs = useRef<Array<HTMLDivElement | null>>([]);
  const chipRefs = useRef(new Map<string, HTMLDivElement>());
  const chapterSignatures = useRef(new Map<number, string>());
  const chipSignatures = useRef(new Map<string, string>());

  useEffect(() => {
    let frame = 0;
    chapterSignatures.current.clear();
    chipSignatures.current.clear();

    const update = () => {
      frame = 0;
      const view = viewRef.current;
      if (view.width <= 0) return;

      const { x, y, zoom, width, height } = view;

      layout.chapters.forEach((chapter, index) => {
        const element = chapterRefs.current[index];
        if (!element) return;

        const screenX = (chapter.x - x) * zoom + width / 2;
        const screenY = (y + chapter.y) * zoom + height / 2 - 92;
        const visible =
          screenX > -360 &&
          screenX < width + 360 &&
          screenY > -260 &&
          screenY < height + 260;
        const opacity = visible
          ? String(Math.max(0.2, Math.min(1, 1 - (zoom - 2.2) / 3.2)))
          : "0";
        const signature = `${screenX}|${screenY}|${visible}|${opacity}`;
        if (chapterSignatures.current.get(index) === signature) return;
        chapterSignatures.current.set(index, signature);

        element.style.transform = `translate3d(${screenX}px, ${screenY}px, 0)`;
        element.style.visibility = visible ? "visible" : "hidden";
        element.style.opacity = opacity;
      });

      layout.photos.forEach((photo) => {
        const element = chipRefs.current.get(photo.id);
        if (!element) return;

        const screenWidth = photo.w * zoom;
        const screenLeft = (photo.x - x) * zoom + width / 2;
        const screenRight = screenLeft + screenWidth;
        const rawX = screenLeft + 10;
        const screenX = Math.max(8, Math.min(width - 8, rawX));
        const screenY =
          (y + photo.y + photo.h) * zoom + height / 2 - 10;
        const detailed = screenWidth >= 225;
        const fullyHorizontal =
          screenLeft >= -0.5 && screenRight <= width + 0.5;
        const visible =
          screenWidth >= 135 &&
          fullyHorizontal &&
          rawX > -220 &&
          rawX < width + 220 &&
          screenY > 108 &&
          screenY < height + 120;
        const opacity = visible
          ? String(Math.min(1, (screenWidth - 135) / 70))
          : "0";
        const signature = `${screenX}|${screenY}|${visible}|${opacity}|${detailed}`;
        if (chipSignatures.current.get(photo.id) === signature) return;
        chipSignatures.current.set(photo.id, signature);

        element.style.transform = `translate3d(${screenX}px, ${screenY}px, 0) translateY(-100%)`;
        element.style.visibility = visible ? "visible" : "hidden";
        element.style.opacity = opacity;
        element.dataset.detail = detailed ? "true" : "false";
      });
    };

    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };

    schedule();
    const unsubscribe = subscribeAtlasViewChange(schedule);
    const onVisibility = () => {
      if (!document.hidden) schedule();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [layout, viewRef]);

  return (
    <div className="overlay-layer" aria-hidden="true">
      {layout.chapters.map((chapter, index) => {
        const title =
          chapter.month !== null
            ? MONTH_NAMES[chapter.month - 1] ?? String(chapter.month)
            : chapter.year !== null
              ? String(chapter.year)
              : "Undated";
        const part = chapter.label.includes("·")
          ? chapter.label.split("·")[1]?.trim()
          : null;
        const meta = [
          chapter.year !== null && chapter.month !== null
            ? String(chapter.year)
            : null,
          `${chapter.photos.length} ${
            chapter.photos.length === 1 ? "frame" : "frames"
          }`,
          part,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <div
            key={`${chapter.label}-${index}`}
            ref={(element) => {
              chapterRefs.current[index] = element;
            }}
            className="year-label"
            style={{ visibility: "hidden" }}
          >
            <span className="year-label-number">{title}</span>
            <span className="year-label-meta">{meta}</span>
          </div>
        );
      })}

      {layout.photos.map((photo) => (
        <div
          key={photo.id}
          ref={(element) => {
            if (element) chipRefs.current.set(photo.id, element);
            else chipRefs.current.delete(photo.id);
          }}
          className="photo-chip"
          data-detail="false"
          style={{ visibility: "hidden" }}
        >
          <span className="photo-chip-date">{photo.dateLabel}</span>
          <span className="photo-chip-camera">{cameraExif(photo)}</span>
          <span className="photo-chip-exif">{compactExif(photo)}</span>
        </div>
      ))}
    </div>
  );
}
