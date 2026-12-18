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
      <div className="pointer-events-auto max-w-sm rounded-[0.2rem] bg-ink/85 p-6 text-center backdrop-blur-xl">
        <p className="text-[0.55rem] uppercase tracking-[0.22em] text-paper/55">
          Atlas unavailable
        </p>
        <p className="mt-3 text-sm leading-6 text-paper/55">
          This browser could not start the 3D map. The photographic index is
          still available.
        </p>
        <Link
          href="/grid"
          className="mt-5 inline-block bg-paper/[0.06] px-5 py-2.5 text-[0.55rem] uppercase tracking-[0.18em] text-paper/75 transition-colors hover:bg-paper/10 hover:text-white"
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
  const cameraPanelPhoto = hovered ?? latestPhoto;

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
        <div className="atlas-header-left">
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
          <div className="atlas-header-meta">
            <span className="atlas-header-count">
              {photos.length} {photos.length === 1 ? "frame" : "frames"}
            </span>
            <span className="atlas-header-sep" aria-hidden="true" />
            <span className="atlas-header-sub">A map of light</span>
          </div>
        </div>
        <div className="atlas-header-right">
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
            <nav className="year-nav" aria-label="Timeline">
              <span className="year-nav-label" aria-hidden="true">
                Timeline
              </span>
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

          {cameraPanelPhoto ? (
            <aside className="camera-panel" aria-label="Camera settings">
              <div className="camera-panel-kicker">
                <span>{cameraPanelPhoto.dateLabel}</span>
                <span>
                  No. {String(cameraPanelPhoto.order + 1).padStart(3, "0")}
                </span>
              </div>
              {cameraPanelPhoto.title ? (
                <h2 className="camera-panel-title">{cameraPanelPhoto.title}</h2>
              ) : null}
              <p className="camera-panel-line camera-panel-line--primary">
                {cameraExif(cameraPanelPhoto) || "Camera unknown"}
              </p>
              {cameraPanelPhoto.exif.lens ? (
                <p className="camera-panel-line">
                  {cameraPanelPhoto.exif.lens}
                </p>
              ) : null}
              <p className="camera-panel-line">
                {fullExif(cameraPanelPhoto) || "Settings unavailable"}
              </p>
              <p className="camera-panel-line camera-panel-line--secondary">
                {formatDimensions(
                  cameraPanelPhoto.width,
                  cameraPanelPhoto.height,
                )}
              </p>
            </aside>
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
