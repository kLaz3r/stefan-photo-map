import assert from "node:assert/strict";
import {
  advanceCameraInertia,
  CAMERA_PAN_MARGIN,
  clampCameraToLayout,
  createCameraState,
  fitAllCamera,
  focusPhotosCamera,
  stopCameraInertia,
  zoomAtScreenPoint,
} from "../src/lib/atlas/camera";
import type { AtlasLayout } from "../src/types/photo";

const layout: AtlasLayout = {
  photos: [],
  chapters: [],
  path: [],
  width: 4000,
  height: 2500,
};

function makeCamera() {
  const camera = createCameraState();
  camera.viewWidth = 1000;
  camera.viewHeight = 800;
  camera.minZoom = 0.1;
  camera.maxZoom = 6;
  camera.targetZoom = 1;
  camera.zoom = 1;
  return camera;
}

{
  const camera = makeCamera();
  camera.targetX = 100000;
  camera.targetY = -100000;
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetX, layout.width + CAMERA_PAN_MARGIN - 500);
  assert.equal(camera.targetY, -layout.height - CAMERA_PAN_MARGIN + 400);
}

{
  const camera = makeCamera();
  camera.targetX = -100000;
  camera.targetY = 100000;
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetX, -CAMERA_PAN_MARGIN + 500);
  assert.equal(camera.targetY, CAMERA_PAN_MARGIN - 400);
}

{
  const camera = makeCamera();
  camera.targetZoom = 100;
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetZoom, camera.maxZoom);
  camera.targetZoom = 0.0001;
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetZoom, camera.minZoom);
}

{
  const camera = makeCamera();
  camera.viewWidth = 0;
  camera.viewHeight = 0;
  camera.targetZoom = 1;
  camera.targetX = 999;
  camera.targetY = -999;
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetZoom, 1);
  assert.equal(camera.targetX, 999);
  assert.equal(camera.targetY, -999);
}

{
  const camera = makeCamera();
  zoomAtScreenPoint(camera, 0, 0, 2);
  assert.equal(camera.targetZoom, 2);
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetX, -CAMERA_PAN_MARGIN + camera.viewWidth / (2 * camera.targetZoom));
}

{
  // Zooming around a screen point should keep the world point under the
  // cursor fixed before layout clamping is applied.
  const camera = makeCamera();
  camera.targetX = 1800;
  camera.targetY = -1200;
  const screenX = 730;
  const screenY = 260;
  const worldBeforeX = camera.targetX + (screenX - camera.viewWidth / 2) / camera.targetZoom;
  const worldBeforeY = camera.targetY - (screenY - camera.viewHeight / 2) / camera.targetZoom;

  zoomAtScreenPoint(camera, screenX, screenY, 1.75);

  const worldAfterX = camera.targetX + (screenX - camera.viewWidth / 2) / camera.targetZoom;
  const worldAfterY = camera.targetY - (screenY - camera.viewHeight / 2) / camera.targetZoom;
  assert.ok(Math.abs(worldAfterX - worldBeforeX) < 0.001);
  assert.ok(Math.abs(worldAfterY - worldBeforeY) < 0.001);
}

{
  const camera = makeCamera();
  camera.targetZoom = camera.maxZoom;
  zoomAtScreenPoint(camera, 500, 400, 2);
  assert.equal(camera.targetZoom, camera.maxZoom);

  camera.targetZoom = camera.minZoom;
  zoomAtScreenPoint(camera, 500, 400, 0.5);
  assert.equal(camera.targetZoom, camera.minZoom);
}

{
  const camera = makeCamera();
  fitAllCamera(camera, layout, 40);
  assert.ok(camera.targetZoom >= camera.minZoom);
  assert.ok(camera.targetZoom <= camera.maxZoom);
  assert.ok(Math.abs(camera.targetX - layout.width / 2) < 0.001);
  assert.ok(Math.abs(camera.targetY + layout.height / 2) < 0.001);
}

{
  const photoLayout = {
    ...layout,
    photos: [
      { id: "a", x: 1800, y: 1000, w: 340, h: 400 },
      { id: "b", x: 2200, y: 1000, w: 340, h: 400 },
    ],
  } as unknown as AtlasLayout;
  const camera = makeCamera();
  focusPhotosCamera(camera, photoLayout, ["a"], false);
  assert.ok(Math.abs(camera.targetX - 1970) < 0.001);
  assert.ok(Math.abs(camera.targetY + 1200) < 0.001);
  assert.ok(camera.targetZoom <= 1.1);

  camera.targetX = 999;
  camera.targetY = -999;
  camera.targetZoom = 0.5;
  focusPhotosCamera(camera, photoLayout, ["missing"], false);
  assert.equal(camera.targetX, 999);
  assert.equal(camera.targetY, -999);
  assert.equal(camera.targetZoom, 0.5);
}

{
  const camera = makeCamera();
  camera.targetX = 1800;
  camera.targetY = -1200;
  camera.velocityX = 600;
  camera.velocityY = -300;

  assert.equal(advanceCameraInertia(camera, layout, 0.016), true);
  assert.ok(camera.targetX > 1800);
  assert.ok(camera.targetY < -1200);
  assert.ok(Math.hypot(camera.velocityX, camera.velocityY) < Math.hypot(600, -300));

  const pausedX = camera.targetX;
  const pausedY = camera.targetY;
  camera.panning = true;
  assert.equal(advanceCameraInertia(camera, layout, 0.016), false);
  assert.equal(camera.targetX, pausedX);
  assert.equal(camera.targetY, pausedY);

  stopCameraInertia(camera);
  assert.equal(camera.panning, false);
  assert.equal(camera.velocityX, 0);
  assert.equal(camera.velocityY, 0);
}

console.log("Atlas camera: all checks passed.");
