"use client";

import { useEffect, useRef } from "react";
import type { AtlasLayout } from "@/types/photo";
import type { AtlasView } from "@/lib/atlas/camera";
import { subscribeAtlasViewChange } from "@/lib/atlas/view-events";

type Props = {
  layout: AtlasLayout;
  viewRef: React.MutableRefObject<AtlasView>;
  onFocusChapter: (index: number) => void;
};

export function Minimap({ layout, viewRef, onFocusChapter }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      const view = viewRef.current;
      const element = viewportRef.current;

      if (
        !element ||
        layout.width <= 0 ||
        layout.height <= 0 ||
        view.width <= 0
      ) {
        return;
      }

      const viewportWorldWidth = view.width / view.zoom;
      const viewportWorldHeight = view.height / view.zoom;
      const left = Math.max(0, view.x - viewportWorldWidth / 2);
      const top = Math.max(0, -view.y - viewportWorldHeight / 2);
      const right = Math.min(layout.width, view.x + viewportWorldWidth / 2);
      const bottom = Math.min(layout.height, -view.y + viewportWorldHeight / 2);

      element.style.left = `${(left / layout.width) * 100}%`;
      element.style.top = `${(top / layout.height) * 100}%`;
      element.style.width = `${Math.max(0, right - left) / layout.width * 100}%`;
      element.style.height = `${Math.max(0, bottom - top) / layout.height * 100}%`;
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

  if (layout.width === 0 || layout.height === 0) return null;

  return (
    <div className="minimap" role="group" aria-label="Atlas overview">
      <div className="minimap-title">
        <span>Atlas</span>
        <span>Full view</span>
      </div>
      <div className="minimap-canvas">
        {layout.chapters.map((chapter, index) => (
          <button
            key={`${chapter.label}-${index}`}
            type="button"
            className="minimap-chapter"
            title={chapter.label}
            aria-label={`Focus ${chapter.label}`}
            style={{
              left: `${(chapter.x / layout.width) * 100}%`,
              top: `${(chapter.y / layout.height) * 100}%`,
              width: `${(chapter.width / layout.width) * 100}%`,
              height: `${(chapter.height / layout.height) * 100}%`,
            }}
            onClick={() => onFocusChapter(index)}
          />
        ))}
        <div ref={viewportRef} className="minimap-viewport" />
      </div>
    </div>
  );
}
