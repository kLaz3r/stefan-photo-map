"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { AtlasLayout, LayoutPhoto } from "@/types/photo";
import type { AtlasCameraApi, AtlasView } from "@/lib/atlas/camera";
import {
  cameraExif,
  formatDimensions,
  fullExif,
} from "@/lib/atlas/format";
import { OverlayLabels } from "./OverlayLabels";
import { Minimap } from "./Minimap";
import { GalleryLightbox } from "./GalleryLightbox";

const AtlasCanvas = dynamic(() => import("./AtlasCanvas"), {
  ssr: false,
  loading: () => null,
});

type Props = {
  layout: AtlasLayout;
};

type BoundaryProps = {
  children: ReactNode;
  fallback: ReactNode;
};

class CanvasErrorBoundary extends Component<
  BoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function IconPlus() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function IconMinus() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8h10" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function IconFit() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5.5 3H3v2.5M10.5 3H13v2.5M5.5 13H3v-2.5M10.5 13H13v-2.5"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </svg>
  );
}

function CanvasFallback() {
  return (
    <div className="pointer-events-none absolute inset-0 z-[35] grid place-items-center px-6">
      <div className="pointer-events-auto max-w-sm border border-paper/15 bg-ink/80 p-5 text-center backdrop-blur-xl">
        <p className="text-[0.55rem] uppercase tracking-[0.24em] text-brass">
          Atlas unavailable
        </p>
        <p className="mt-2 text-sm leading-6 text-paper/65">
          This browser could not start the 3D map. The photographic index is
          still available.
        </p>
        <Link
          href="/grid"
          className="mt-4 inline-block border border-paper/20 px-4 py-2 text-[0.56rem] uppercase tracking-[0.18em] text-paper/80 transition-colors hover:border-brass hover:text-brass"
        >
          Open the index
        </Link>
      </div>
    </div>
  );
}

export function AtlasExperience({ layout }: Props) {
  const [compact, setCompact] = useState<boolean | null>(null);
  const photos = layout.photos;
  const viewRef = useRef<AtlasView>({
    x: 0,
    y: 0,
    zoom: 0.2,
    width: 0,
    height: 0,
    dirty: true,
  });
  const cameraApiRef = useRef<AtlasCameraApi | null>(null);

  const [canvasMounted, setCanvasMounted] = useState(false);
  const [posterVisible, setPosterVisible] = useState(true);
  const [hintVisible, setHintVisible] = useState(true);
  const [hoveredPhoto, setHoveredPhoto] = useState<LayoutPhoto | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [canvasFailed, setCanvasFailed] = useState(false);

  const latestPhoto = photos[photos.length - 1] ?? null;

  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px)");
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHintVisible(false), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!canvasMounted) return;
    const timer = window.setTimeout(() => setPosterVisible(false), 900);
    return () => window.clearTimeout(timer);
  }, [canvasMounted]);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!context) {
      setCanvasFailed(true);
      return;
    }
    context.getExtension("WEBGL_lose_context")?.loseContext();
  }, []);

  const applyHash = useCallback(() => {
    const match = window.location.hash.match(/^#photo\/(.+)$/);
    if (!match) {
      setLightboxIndex(-1);
      return;
    }

    const id = decodeURIComponent(match[1]);
    const nextIndex = photos.findIndex((photo) => photo.id === id);
    if (nextIndex >= 0) setLightboxIndex(nextIndex);
  }, [photos]);

  useEffect(() => {
    applyHash();
    window.addEventListener("hashchange", applyHash);
    window.addEventListener("popstate", applyHash);
    return () => {
      window.removeEventListener("hashchange", applyHash);
      window.removeEventListener("popstate", applyHash);
    };
  }, [applyHash]);

  const updateHash = useCallback(
    (index: number, mode: "push" | "replace" = "replace") => {
      if (index < 0) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
        return;
      }

      const photo = photos[index];
      if (!photo) return;
      const url = `${window.location.pathname}${window.location.search}#photo/${encodeURIComponent(photo.id)}`;
      const currentState = window.history.state as { atlasPhoto?: boolean } | null;

      if (mode === "push") {
        window.history.pushState({ atlasPhoto: true }, "", url);
        return;
      }

      window.history.replaceState(
        currentState?.atlasPhoto ? { atlasPhoto: true } : currentState,
        "",
        url,
      );
    },
    [photos],
  );

  const handleReady = useCallback((api: AtlasCameraApi) => {
    cameraApiRef.current = api;
    setCanvasMounted(true);
  }, []);

  const handleFirstInteraction = useCallback(() => {
    setHintVisible(false);
  }, []);

  const handleOpenPhoto = useCallback(
    (photo: LayoutPhoto) => {
      const index = photos.findIndex((item) => item.id === photo.id);
      if (index < 0) return;
      setLightboxIndex(index);
      setHoveredPhoto(null);
      updateHash(index, "push");
    },
    [photos, updateHash],
  );

  const handleCloseLightbox = useCallback(() => {
    setLightboxIndex(-1);
    const state = window.history.state as { atlasPhoto?: boolean } | null;
    if (state?.atlasPhoto) {
      window.history.back();
    } else {
      updateHash(-1);
    }
  }, [updateHash]);

  const handleViewLightbox = useCallback(
    (index: number) => {
      setLightboxIndex(index);
      updateHash(index);
    },
    [updateHash],
  );

  const years = useMemo(() => {
    const values = new Set<number>();
    layout.chapters.forEach((chapter) => {
      if (chapter.year !== null) values.add(chapter.year);
    });
    return [...values].sort((a, b) => a - b);
  }, [layout.chapters]);

  const lightboxOpen = lightboxIndex >= 0;
  const hovered = hoveredPhoto;

  return (
    <div className="atlas-root">
      <div className="atlas-bg" />

      {posterVisible && latestPhoto ? (
        <div
          className="atlas-poster transition-opacity duration-1000"
          style={{ opacity: canvasMounted ? 0 : 1 }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={latestPhoto.sources.large}
            alt=""
            fetchPriority="high"
            decoding="async"
          />
          <div className="atlas-poster-copy">
            <p>Stefan Nasturas / Photography</p>
            <h1>
              A map of <em>light</em>.
            </h1>
            <p className="atlas-poster-hint">
              Drag to explore · scroll to zoom · select a frame
            </p>
          </div>
        </div>
      ) : null}

      {compact !== null && !canvasFailed ? (
        <CanvasErrorBoundary fallback={<CanvasFallback />}>
          <AtlasCanvas
            layout={layout}
            viewRef={viewRef}
            compact={compact}
            paused={lightboxOpen}
            onReady={handleReady}
            onOpenPhoto={handleOpenPhoto}
            onHoverPhoto={setHoveredPhoto}
            onFirstInteraction={handleFirstInteraction}
            onError={() => setCanvasFailed(true)}
          />
        </CanvasErrorBoundary>
      ) : null}

      <div className="edge-scrim edge-scrim--top" />
      <div className="edge-scrim edge-scrim--bottom" />

      {compact !== null ? (
        <OverlayLabels layout={layout} viewRef={viewRef} />
      ) : null}

      {canvasFailed ? <CanvasFallback /> : null}

      <div className="vignette" />
      <div className="grain" />

      <header className="atlas-header">
        <div>
          <a
            href="https://www.instagram.com/stefn.arw/"
            target="_blank"
            rel="noopener noreferrer"
            className="wordmark"
            aria-label="Stefan Nasturas on Instagram — @stefn.arw"
          >
            <span className="wordmark-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <rect
                  x="3.25"
                  y="3.25"
                  width="17.5"
                  height="17.5"
                  rx="5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="4"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <circle cx="17.2" cy="6.8" r="1" fill="currentColor" />
              </svg>
            </span>
            <span className="wordmark-handle">@stefn.arw</span>
          </a>
          <div className="atlas-header-sub">A map of light</div>
        </div>
        <div className="atlas-header-right">
          <span className="atlas-header-count">
            {photos.length} {photos.length === 1 ? "frame" : "frames"}
          </span>
          <Link href="/grid">Grid</Link>
        </div>
      </header>

      {!lightboxOpen ? (
        <>
          <div
            className="atlas-help"
            data-hidden={!hintVisible || canvasFailed}
          >
            <span>{compact ? "Drag" : "Drag to explore"}</span>
            <span className="atlas-help-sep" />
            <span>{compact ? "Pinch to zoom" : "Scroll to zoom"}</span>
            <span className="atlas-help-sep" />
            <span>{compact ? "Tap a frame" : "Select a frame"}</span>
          </div>

          <div className="zoom-controls">
            <button
              type="button"
              className="control-button"
              aria-label="Zoom in"
              onClick={() => cameraApiRef.current?.zoomBy(1.35)}
            >
              <IconPlus />
            </button>
            <button
              type="button"
              className="control-button"
              aria-label="Zoom out"
              onClick={() => cameraApiRef.current?.zoomBy(0.74)}
            >
              <IconMinus />
            </button>
            <button
              type="button"
              className="control-button"
              aria-label="Fit the whole atlas"
              title="Fit the whole atlas"
              onClick={() => cameraApiRef.current?.fitAll()}
            >
              <IconFit />
            </button>
            <button
              type="button"
              className="control-button control-button--wide"
              onClick={() => cameraApiRef.current?.reset()}
            >
              Recent
            </button>
          </div>

          {years.length > 0 ? (
            <nav className="year-nav" aria-label="Jump to year">
              <button
                type="button"
                className="year-nav-all"
                onClick={() => cameraApiRef.current?.fitAll()}
              >
                All
              </button>
              {years.map((year) => (
                <button
                  key={year}
                  type="button"
                  onClick={() => cameraApiRef.current?.focusYear(year)}
                >
                  {year}
                </button>
              ))}
            </nav>
          ) : null}

          <Minimap
            layout={layout}
            viewRef={viewRef}
            onFocusChapter={(index) => cameraApiRef.current?.focusChapter(index)}
          />

          {hovered ? (
            <div className="hover-card" aria-live="polite">
              <div className="hover-card-kicker">
                <span>{hovered.dateLabel}</span>
                <span>No. {String(hovered.order + 1).padStart(3, "0")}</span>
              </div>
              {hovered.title ? (
                <h2 className="hover-card-title">{hovered.title}</h2>
              ) : null}
              <p className="hover-card-line">
                {cameraExif(hovered) || "Camera unknown"}
              </p>
              {hovered.exif.lens ? (
                <p className="hover-card-line">{hovered.exif.lens}</p>
              ) : null}
              <div className="hover-card-divider" />
              <p className="hover-card-line">
                {fullExif(hovered) || "Settings unavailable"}
              </p>
              <p className="hover-card-line">
                {formatDimensions(hovered.width, hovered.height)}
              </p>
            </div>
          ) : null}
        </>
      ) : null}

      <GalleryLightbox
        photos={photos}
        index={lightboxIndex}
        open={lightboxOpen}
        onClose={handleCloseLightbox}
        onView={handleViewLightbox}
      />

      <div className="sr-only" aria-live="polite">
        {hovered
          ? `${hovered.dateLabel}. ${cameraExif(hovered) || ""}. ${fullExif(hovered) || ""}.`
          : ""}
      </div>
    </div>
  );
}
