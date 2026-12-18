import type { AtlasLayout } from "@/types/photo";

export type AtlasView = {
  x: number;
  y: number;
  zoom: number;
  width: number;
  height: number;
  dirty: boolean;
};

export type AtlasCameraApi = {
  fitAll: () => void;
  focusLatest: () => void;
  focusYear: (year: number | null) => void;
  focusChapter: (index: number) => void;
  focusPhotos: (photoIds: string[]) => void;
  zoomBy: (factor: number) => void;
  reset: () => void;
};

export type CameraState = {
  x: number;
  y: number;
  zoom: number;
  targetX: number;
  targetY: number;
  targetZoom: number;
  panning: boolean;
  velocityX: number;
  velocityY: number;
  minZoom: number;
  maxZoom: number;
  viewWidth: number;
  viewHeight: number;
  initialized: boolean;
};

export const CAMERA_MAX_ZOOM = 6;
export const CAMERA_PAN_MARGIN = 200;
export const CAMERA_POSITION_DAMPING = 8.5;
export const CAMERA_ZOOM_DAMPING = 6.5;
export const CAMERA_INERTIA_DECAY = 5.5;
const CAMERA_MIN_INERTIA_SPEED = 0.02;

export function createCameraState(): CameraState {
  return {
    x: 0,
    y: 0,
    zoom: 0.2,
    targetX: 0,
    targetY: 0,
    targetZoom: 0.2,
    panning: false,
    velocityX: 0,
    velocityY: 0,
    minZoom: 0.05,
    maxZoom: CAMERA_MAX_ZOOM,
    viewWidth: 0,
    viewHeight: 0,
    initialized: false,
  };
}

export function stopCameraInertia(camera: CameraState) {
  camera.panning = false;
  camera.velocityX = 0;
  camera.velocityY = 0;
}

/**
 * Advance pan inertia after a drag ends. Velocities are in world units per
 * second; returns true while the camera is still gliding.
 */
export function advanceCameraInertia(
  camera: CameraState,
  layout: AtlasLayout,
  deltaSeconds: number,
) {
  if (camera.panning) return false;

  const speed = Math.hypot(camera.velocityX, camera.velocityY);
  if (speed < CAMERA_MIN_INERTIA_SPEED) {
    if (speed > 0) stopCameraInertia(camera);
    return false;
  }

  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  if (dt <= 0) return true;

  const previousX = camera.targetX;
  const previousY = camera.targetY;
  camera.targetX += camera.velocityX * dt;
  camera.targetY += camera.velocityY * dt;

  const decay = Math.exp(-CAMERA_INERTIA_DECAY * dt);
  camera.velocityX *= decay;
  camera.velocityY *= decay;

  clampCameraToLayout(camera, layout);

  if (Math.abs(camera.targetX - previousX) < 0.0001) camera.velocityX = 0;
  if (Math.abs(camera.targetY - previousY) < 0.0001) camera.velocityY = 0;

  if (Math.hypot(camera.velocityX, camera.velocityY) < CAMERA_MIN_INERTIA_SPEED) {
    stopCameraInertia(camera);
    return false;
  }

  return true;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function fitZoom(
  layoutWidth: number,
  layoutHeight: number,
  viewWidth: number,
  viewHeight: number,
  paddingX: number,
  paddingY: number,
) {
  const availableWidth = Math.max(1, viewWidth - paddingX * 2);
  const availableHeight = Math.max(1, viewHeight - paddingY * 2);
  return Math.min(
    availableWidth / Math.max(1, layoutWidth),
    availableHeight / Math.max(1, layoutHeight),
  );
}

/**
 * Camera coordinates use world-up (y up), while layout coordinates use
 * document-down (y down). This helper converts a layout coordinate into the
 * camera's world coordinate.
 */
export function toWorldY(layoutY: number) {
  return -layoutY;
}

export function clampCameraToLayout(
  camera: CameraState,
  layout: AtlasLayout,
  margin = CAMERA_PAN_MARGIN,
) {
  camera.targetZoom = clamp(
    camera.targetZoom,
    camera.minZoom,
    camera.maxZoom,
  );
  if (camera.viewWidth <= 1 || camera.viewHeight <= 1) return;
  const zoom = camera.targetZoom;
  const halfW = camera.viewWidth / (2 * zoom);
  const halfH = camera.viewHeight / (2 * zoom);

  const minWorldX = 0 - margin;
  const maxWorldX = layout.width + margin;
  const minWorldY = -layout.height - margin;
  const maxWorldY = 0 + margin;

  const contentWidth = maxWorldX - minWorldX;
  const contentHeight = maxWorldY - minWorldY;

  if (contentWidth <= halfW * 2) {
    camera.targetX = (minWorldX + maxWorldX) / 2;
  } else {
    camera.targetX = clamp(
      camera.targetX,
      minWorldX + halfW,
      maxWorldX - halfW,
    );
  }

  if (contentHeight <= halfH * 2) {
    camera.targetY = (minWorldY + maxWorldY) / 2;
  } else {
    camera.targetY = clamp(
      camera.targetY,
      minWorldY + halfH,
      maxWorldY - halfH,
    );
  }
}

export function setTargetFromBounds(
  camera: CameraState,
  layout: AtlasLayout,
  bounds: { x: number; y: number; width: number; height: number },
  paddingX: number,
  paddingY: number,
  maxZoom = 1.4,
) {
  if (camera.viewWidth <= 1 || camera.viewHeight <= 1) return;
  stopCameraInertia(camera);

  const zoom = clamp(
    fitZoom(
      bounds.width,
      bounds.height,
      camera.viewWidth,
      camera.viewHeight,
      paddingX,
      paddingY,
    ),
    camera.minZoom,
    Math.min(maxZoom, camera.maxZoom),
  );

  camera.targetZoom = zoom;
  camera.targetX = bounds.x + bounds.width / 2;
  camera.targetY = toWorldY(bounds.y + bounds.height / 2);
  clampCameraToLayout(camera, layout);
}

export function fitAllCamera(
  camera: CameraState,
  layout: AtlasLayout,
  padding = 72,
  maxZoom = 1.4,
) {
  setTargetFromBounds(
    camera,
    layout,
    { x: 0, y: 0, width: layout.width, height: layout.height },
    padding,
    padding,
    maxZoom,
  );
  const fit = fitZoom(
    layout.width,
    layout.height,
    camera.viewWidth,
    camera.viewHeight,
    padding,
    padding,
  );
  camera.minZoom = Math.max(0.02, fit * 0.82);
  camera.targetZoom = Math.max(camera.targetZoom, camera.minZoom);
}

function boundsForPhotos(photos: AtlasLayout["photos"]) {
  const left = Math.min(...photos.map((photo) => photo.x));
  const top = Math.min(...photos.map((photo) => photo.y));
  const right = Math.max(...photos.map((photo) => photo.x + photo.w));
  const bottom = Math.max(...photos.map((photo) => photo.y + photo.h));

  return {
    x: left - 8,
    y: top - 8,
    width: right - left + 16,
    height: bottom - top + 16,
  };
}

export function focusLatestCamera(
  camera: CameraState,
  layout: AtlasLayout,
  compact: boolean,
) {
  const lastChapter = layout.chapters[layout.chapters.length - 1];
  if (!lastChapter) return;

  if (compact) {
    // On mobile, open on the complete latest group with breathing room at
    // the edges instead of cropping into a few photos.
    setTargetFromBounds(
      camera,
      layout,
      {
        x: lastChapter.x,
        y: Math.max(0, lastChapter.y - YEAR_LABEL_SPACE),
        width: lastChapter.width,
        height: lastChapter.height + YEAR_LABEL_SPACE,
      },
      16,
      78,
      1.15,
    );
    return;
  }

  const cluster = lastChapter.photos.slice(-6);
  if (cluster.length === 0) return;

  const bounds = boundsForPhotos(cluster);

  setTargetFromBounds(
    camera,
    layout,
    bounds,
    56,
    56,
    0.85,
  );
}

export const YEAR_LABEL_SPACE = 160;

export function focusRecentCamera(
  camera: CameraState,
  layout: AtlasLayout,
  compact: boolean,
) {
  const chapters = layout.chapters;
  if (chapters.length === 0) return;

  if (compact || layout.photos.length > 80) {
    focusLatestCamera(camera, layout, compact);
    return;
  }

  const recent = chapters.slice(-2);
  const left = Math.min(...recent.map((chapter) => chapter.x));
  const right = Math.max(
    ...recent.map((chapter) => chapter.x + chapter.width),
  );
  const top = Math.min(...recent.map((chapter) => chapter.y)) - YEAR_LABEL_SPACE;
  const bottom = Math.max(
    ...recent.map((chapter) => chapter.y + chapter.height),
  );

  setTargetFromBounds(
    camera,
    layout,
    {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    },
    56,
    72,
    0.92,
  );
}

export function focusChapterCamera(
  camera: CameraState,
  layout: AtlasLayout,
  chapter: AtlasLayout["chapters"][number],
  compact: boolean,
) {
  if (chapter.photos.length > 12) {
    const cluster = chapter.photos.slice(0, compact ? 4 : 6);
    const clusterBounds = boundsForPhotos(cluster);

    setTargetFromBounds(
      camera,
      layout,
      {
        x: clusterBounds.x,
        y: Math.max(0, clusterBounds.y - YEAR_LABEL_SPACE),
        width: clusterBounds.width,
        height: clusterBounds.height + YEAR_LABEL_SPACE,
      },
      compact ? 30 : 56,
      compact ? 72 : 56,
      compact ? 0.92 : 0.9,
    );
    return;
  }

  setTargetFromBounds(
    camera,
    layout,
    {
      x: chapter.x,
      y: chapter.y - YEAR_LABEL_SPACE,
      width: chapter.width,
      height: chapter.height + YEAR_LABEL_SPACE,
    },
    compact ? 28 : 64,
    compact ? 72 : 64,
    compact ? 0.95 : 1.15,
  );
}

export function focusYearCamera(
  camera: CameraState,
  layout: AtlasLayout,
  year: number | null,
  compact: boolean,
) {
  const chapter =
    layout.chapters.find((item) => item.year === year) ??
    layout.chapters.find((item) => item.year !== null);
  if (!chapter) return;

  focusChapterCamera(camera, layout, chapter, compact);
}

export function focusPhotosCamera(
  camera: CameraState,
  layout: AtlasLayout,
  photoIds: readonly string[],
  compact: boolean,
) {
  if (photoIds.length === 0) return;
  const wanted = new Set(photoIds);
  const selected = layout.photos.filter((photo) => wanted.has(photo.id));
  if (selected.length === 0) return;

  // Large periods (a busy year or month) can span several chapters. Focus the
  // start of the period at a readable zoom instead of pulling far back.
  const cluster =
    selected.length > 12
      ? selected.slice(0, compact ? 4 : 6)
      : selected;

  setTargetFromBounds(
    camera,
    layout,
    boundsForPhotos(cluster),
    compact ? 26 : 64,
    compact ? 86 : 72,
    compact ? 0.95 : 1.1,
  );
}

export function zoomAtScreenPoint(
  camera: CameraState,
  screenX: number,
  screenY: number,
  factor: number,
) {
  const newZoom = clamp(
    camera.targetZoom * factor,
    camera.minZoom,
    camera.maxZoom,
  );
  if (newZoom === camera.targetZoom) return;
  stopCameraInertia(camera);

  const offsetX = screenX - camera.viewWidth / 2;
  const offsetY = screenY - camera.viewHeight / 2;

  const worldX = camera.targetX + offsetX / camera.targetZoom;
  const worldY = camera.targetY - offsetY / camera.targetZoom;

  camera.targetZoom = newZoom;
  camera.targetX = worldX - offsetX / newZoom;
  camera.targetY = worldY + offsetY / newZoom;
}
