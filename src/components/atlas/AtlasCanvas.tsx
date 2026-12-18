"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGesture } from "@use-gesture/react";
import * as THREE from "three";
import type { AtlasLayout, LayoutPhoto } from "@/types/photo";
import {
  clamp,
  clampCameraToLayout,
  createCameraState,
  fitAllCamera,
  fitZoom,
  focusChapterCamera,
  focusLatestCamera,
  focusPhotosCamera,
  focusRecentCamera,
  focusYearCamera,
  type AtlasCameraApi,
  type AtlasView,
  type CameraState,
  zoomAtScreenPoint,
} from "@/lib/atlas/camera";
import { notifyAtlasViewChange } from "@/lib/atlas/view-events";
import { PhotoCard } from "./PhotoCard";
import { TimelineThread } from "./TimelineThread";

type AtlasCanvasProps = {
  layout: AtlasLayout;
  viewRef: React.MutableRefObject<AtlasView>;
  compact: boolean;
  paused: boolean;
  onReady: (api: AtlasCameraApi) => void;
  onOpenPhoto: (photo: LayoutPhoto) => void;
  onHoverPhoto: (photo: LayoutPhoto | null) => void;
  onFirstInteraction: () => void;
  onError: () => void;
};

type CameraRigProps = {
  cameraState: CameraState;
  layout: AtlasLayout;
  compact: boolean;
  reducedMotion: boolean;
  viewRef: React.MutableRefObject<AtlasView>;
};

function CameraRig({
  cameraState,
  layout,
  compact,
  reducedMotion,
  viewRef,
}: CameraRigProps) {
  const { camera, size, invalidate } = useThree();

  useEffect(() => {
    const state = cameraState;
    state.viewWidth = size.width;
    state.viewHeight = size.height;

    const fit = fitZoom(
      layout.width,
      layout.height,
      size.width,
      size.height,
      compact ? 28 : 76,
      compact ? 28 : 76,
    );
    state.minZoom = Math.max(0.02, fit * 0.82);

    if (!state.initialized) {
      state.initialized = true;
      if (compact) {
        focusLatestCamera(state, layout, true);
      } else {
        fitAllCamera(state, layout, 76);
      }

      // The first view should appear instantly behind the poster.
      state.x = state.targetX;
      state.y = state.targetY;
      state.zoom = state.targetZoom;
    }

    camera.position.set(state.x, state.y, 1000);
    (camera as THREE.OrthographicCamera).zoom = state.zoom;
    (camera as THREE.OrthographicCamera).updateProjectionMatrix();
    camera.lookAt(state.x, state.y, 0);

    viewRef.current.width = size.width;
    viewRef.current.height = size.height;
    viewRef.current.x = state.x;
    viewRef.current.y = state.y;
    viewRef.current.zoom = state.zoom;
    viewRef.current.dirty = true;
    notifyAtlasViewChange();
  }, [camera, cameraState, compact, layout, size.height, size.width, viewRef]);

  useFrame((_state, rawDelta) => {
    const state = cameraState;

    if (reducedMotion) {
      state.x = state.targetX;
      state.y = state.targetY;
      state.zoom = state.targetZoom;
    } else {
      const delta = Math.min(0.05, rawDelta);
      const smoothing = 1 - Math.exp(-12 * delta);
      state.x += (state.targetX - state.x) * smoothing;
      state.y += (state.targetY - state.y) * smoothing;
      state.zoom += (state.targetZoom - state.zoom) * smoothing;

      if (Math.abs(state.targetX - state.x) < 0.02) state.x = state.targetX;
      if (Math.abs(state.targetY - state.y) < 0.02) state.y = state.targetY;
      if (Math.abs(state.targetZoom - state.zoom) < 0.0001) {
        state.zoom = state.targetZoom;
      }
    }

    camera.position.set(state.x, state.y, 1000);
    (camera as THREE.OrthographicCamera).zoom = state.zoom;
    (camera as THREE.OrthographicCamera).updateProjectionMatrix();
    camera.lookAt(state.x, state.y, 0);

    const view = viewRef.current;
    const changed =
      Math.abs(view.x - state.x) > 0.001 ||
      Math.abs(view.y - state.y) > 0.001 ||
      Math.abs(view.zoom - state.zoom) > 0.00001 ||
      view.width !== size.width ||
      view.height !== size.height;

    view.x = state.x;
    view.y = state.y;
    view.zoom = state.zoom;
    view.width = size.width;
    view.height = size.height;
    if (changed) {
      view.dirty = true;
      notifyAtlasViewChange();
    }

    const settled =
      Math.abs(state.targetX - state.x) < 0.02 &&
      Math.abs(state.targetY - state.y) < 0.02 &&
      Math.abs(state.targetZoom - state.zoom) < 0.0001;

    if (!reducedMotion && !settled) invalidate();
  });

  return null;
}

type SceneProps = {
  cameraState: CameraState;
  layout: AtlasLayout;
  compact: boolean;
  reducedMotion: boolean;
  viewRef: React.MutableRefObject<AtlasView>;
  suppressClickRef: React.MutableRefObject<boolean>;
  onWake: () => void;
  onOpenPhoto: (photo: LayoutPhoto) => void;
  onHoverPhoto: (photo: LayoutPhoto | null) => void;
};

function Scene({
  cameraState,
  layout,
  compact,
  reducedMotion,
  viewRef,
  suppressClickRef,
  onWake,
  onOpenPhoto,
  onHoverPhoto,
}: SceneProps) {
  return (
    <>
      <CameraRig
        cameraState={cameraState}
        layout={layout}
        compact={compact}
        reducedMotion={reducedMotion}
        viewRef={viewRef}
      />
      <TimelineThread path={layout.path} />
      {layout.photos.map((photo) => (
        <PhotoCard
          key={photo.id}
          photo={photo}
          suppressClickRef={suppressClickRef}
          onWake={onWake}
          onOpen={onOpenPhoto}
          onHover={onHoverPhoto}
        />
      ))}
    </>
  );
}

export default function AtlasCanvas({
  layout,
  viewRef,
  compact,
  paused,
  onReady,
  onOpenPhoto,
  onHoverPhoto,
  onFirstInteraction,
  onError,
}: AtlasCanvasProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const cameraState = useRef(createCameraState()).current;
  const suppressClickRef = useRef(false);
  const pinchRef = useRef<{
    startZoom: number;
    anchorX: number;
    anchorY: number;
    localX: number;
    localY: number;
  } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [active, setActive] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const idleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const wake = useCallback(() => {
    setActive(true);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      setActive(false);
    }, 1800);
  }, []);

  useEffect(() => {
    wake();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [wake]);

  useEffect(() => {
    if (!paused) wake();
  }, [paused, wake]);

  useEffect(() => {
    const onVisibility = () => {
      setHidden(document.hidden);
      if (!document.hidden) wake();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [wake]);

  useEffect(() => {
    const element = shellRef.current;
    if (!element) return;

    const onPointerDown = () => {
      suppressClickRef.current = false;
      onFirstInteraction();
      wake();
    };

    element.addEventListener("pointerdown", onPointerDown, { passive: true });
    element.addEventListener("pointermove", wake, { passive: true });
    return () => {
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", wake);
    };
  }, [onFirstInteraction, suppressClickRef, wake]);

  const localPoint = useCallback((clientX: number, clientY: number) => {
    const rect = shellRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }, []);

  const markInteraction = useCallback(() => {
    onFirstInteraction();
    wake();
  }, [onFirstInteraction, wake]);

  const bind = useGesture(
    {
      onDrag: (state) => {
        const camera = cameraState;
        if (state.first) {
          markInteraction();
          shellRef.current?.setAttribute("data-dragging", "true");
        }

        if (
          Math.abs(state.movement[0]) + Math.abs(state.movement[1]) >
          6
        ) {
          suppressClickRef.current = true;
        }

        camera.targetX -= state.delta[0] / camera.targetZoom;
        camera.targetY += state.delta[1] / camera.targetZoom;
        clampCameraToLayout(camera, layout);

        if (state.last) {
          shellRef.current?.setAttribute("data-dragging", "false");
        }
      },
      onPinch: (state) => {
        const camera = cameraState;
        if (state.first) {
          const local = localPoint(state.origin[0], state.origin[1]);
          pinchRef.current = {
            startZoom: camera.targetZoom,
            anchorX:
              camera.targetX +
              (local.x - camera.viewWidth / 2) / camera.targetZoom,
            anchorY:
              camera.targetY -
              (local.y - camera.viewHeight / 2) / camera.targetZoom,
            localX: local.x,
            localY: local.y,
          };
          suppressClickRef.current = true;
          markInteraction();
        }

        const pinch = pinchRef.current;
        if (!pinch) return;

        const scale = state.offset[0] || 1;
        const nextZoom = clamp(
          pinch.startZoom * scale,
          camera.minZoom,
          camera.maxZoom,
        );
        const offsetX = pinch.localX - camera.viewWidth / 2;
        const offsetY = pinch.localY - camera.viewHeight / 2;

        camera.targetZoom = nextZoom;
        camera.targetX = pinch.anchorX - offsetX / nextZoom;
        camera.targetY = pinch.anchorY + offsetY / nextZoom;
        clampCameraToLayout(camera, layout);

        if (state.last) pinchRef.current = null;
      },
    },
    {
      drag: {
        filterTaps: true,
        threshold: 4,
      },
      pinch: {
        scaleBounds: { min: 0.35, max: 4 },
      },
    },
  );

  useEffect(() => {
    const element = shellRef.current;
    if (!element) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const local = localPoint(event.clientX, event.clientY);
      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * window.innerHeight
            : event.deltaY;

      zoomAtScreenPoint(
        cameraState,
        local.x,
        local.y,
        Math.exp(-delta * 0.0016),
      );
      clampCameraToLayout(cameraState, layout);
      markInteraction();
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [cameraState, layout, localPoint, markInteraction]);

  const api = useMemo<AtlasCameraApi>(
    () => ({
      fitAll: () => {
        fitAllCamera(cameraState, layout, compact ? 20 : 76);
        wake();
      },
      focusLatest: () => {
        focusLatestCamera(cameraState, layout, compact);
        wake();
      },
      focusYear: (year) => {
        focusYearCamera(cameraState, layout, year, compact);
        wake();
      },
      focusChapter: (index) => {
        const chapter = layout.chapters[index];
        if (!chapter) return;
        focusChapterCamera(cameraState, layout, chapter, compact);
        wake();
      },
      focusPhotos: (photoIds) => {
        focusPhotosCamera(cameraState, layout, photoIds, compact);
        wake();
      },
      zoomBy: (factor) => {
        zoomAtScreenPoint(
          cameraState,
          cameraState.viewWidth / 2,
          cameraState.viewHeight / 2,
          factor,
        );
        clampCameraToLayout(cameraState, layout);
        wake();
      },
      reset: () => {
        focusRecentCamera(cameraState, layout, compact);
        wake();
      },
    }),
    [cameraState, compact, layout, wake],
  );

  useEffect(() => {
    onReady(api);
  }, [api, onReady]);

  const handleDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const local = localPoint(event.clientX, event.clientY);
    zoomAtScreenPoint(cameraState, local.x, local.y, 1.8);
    clampCameraToLayout(cameraState, layout);
    markInteraction();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const panStep = 90 / cameraState.targetZoom;
    let handled = true;

    switch (event.key) {
      case "ArrowLeft":
        cameraState.targetX -= panStep;
        break;
      case "ArrowRight":
        cameraState.targetX += panStep;
        break;
      case "ArrowUp":
        cameraState.targetY += panStep;
        break;
      case "ArrowDown":
        cameraState.targetY -= panStep;
        break;
      case "+":
      case "=":
        api.zoomBy(1.3);
        break;
      case "-":
      case "_":
        api.zoomBy(0.77);
        break;
      case "0":
      case "f":
      case "F":
        api.fitAll();
        break;
      default:
        handled = false;
    }

    if (handled) {
      event.preventDefault();
      clampCameraToLayout(cameraState, layout);
      markInteraction();
    }
  };

  return (
    <div
      ref={shellRef}
      className="atlas-canvas-shell"
      data-dragging="false"
      tabIndex={0}
      role="region"
      aria-label="Photography atlas. Drag to pan, scroll or pinch to zoom, and select a photograph to open it."
      {...bind()}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
    >
      <Canvas
        orthographic
        dpr={[1, 2]}
        frameloop={paused || hidden ? "never" : active ? "always" : "demand"}
        camera={{
          position: [0, 0, 1000],
          zoom: 0.2,
          near: 0.1,
          far: 5000,
        }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          stencil: false,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          gl.domElement.style.touchAction = "none";
          gl.domElement.addEventListener(
            "webglcontextlost",
            (event) => {
              event.preventDefault();
              onError();
            },
            false,
          );
        }}
      >
        <Scene
          cameraState={cameraState}
          layout={layout}
          compact={compact}
          reducedMotion={reducedMotion}
          viewRef={viewRef}
          suppressClickRef={suppressClickRef}
          onWake={wake}
          onOpenPhoto={onOpenPhoto}
          onHoverPhoto={onHoverPhoto}
        />
      </Canvas>
    </div>
  );
}
