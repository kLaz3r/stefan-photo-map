"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AtlasTimeline as AtlasTimelineData,
  TimelineEntry,
  TimelineScale,
} from "@/lib/atlas/timeline";

type Props = {
  timeline: AtlasTimelineData;
  selected: { scale: TimelineScale; id: string } | null;
  onSelect: (entry: TimelineEntry) => void;
  onFitAll: () => void;
};

const SCALES: Array<{ value: TimelineScale; label: string }> = [
  { value: "year", label: "Year" },
  { value: "month", label: "Month" },
  { value: "day", label: "Day" },
  { value: "session", label: "Session" },
];

export function AtlasTimeline({
  timeline,
  selected,
  onSelect,
  onFitAll,
}: Props) {
  const [scale, setScale] = useState<TimelineScale>("year");
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const entries = timeline[scale];

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const activeKey =
      selected?.scale === scale
        ? `${scale}:${selected.id}`
        : entries[0]
          ? `${scale}:${entries[0].id}`
          : null;
    if (!activeKey) return;

    const target = itemRefs.current.get(activeKey);
    if (!target) return;

    const trackRect = track.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const left =
      track.scrollLeft +
      targetRect.left -
      trackRect.left -
      (trackRect.width - targetRect.width) / 2;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    track.scrollTo({
      left: Math.max(0, left),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [entries, scale, selected]);

  return (
    <section className="atlas-timeline" aria-label="Interactive timeline">
      <div className="timeline-head">
        <span className="timeline-heading">Timeline</span>
        <div className="timeline-scales" role="group" aria-label="Timeline scale">
          {SCALES.map((option) => (
            <button
              key={option.value}
              type="button"
              className="timeline-scale"
              aria-pressed={scale === option.value}
              onClick={() => setScale(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button type="button" className="timeline-all" onClick={onFitAll}>
          All
        </button>
      </div>

      <div className="timeline-track" ref={trackRef}>
        <div className="timeline-track-inner">
          {entries.map((entry) => {
            const active =
              selected?.scale === scale && selected.id === entry.id;
            const refKey = `${scale}:${entry.id}`;

            return (
              <button
                key={entry.id}
                ref={(node) => {
                  if (node) itemRefs.current.set(refKey, node);
                  else itemRefs.current.delete(refKey);
                }}
                type="button"
                className="timeline-item"
                data-active={active}
                aria-pressed={active}
                title={`${entry.label} — ${entry.meta}`}
                onClick={() => onSelect(entry)}
              >
                <span className="timeline-dot" aria-hidden="true" />
                <span className="timeline-item-label">{entry.label}</span>
                <span className="timeline-item-meta">{entry.meta}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
