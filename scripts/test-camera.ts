import assert from "node:assert/strict";
import {
  clampCameraToLayout,
  createCameraState,
  fitAllCamera,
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
  assert.equal(camera.targetX, layout.width + 48 - 500);
  assert.equal(camera.targetY, -layout.height - 48 + 400);
}

{
  const camera = makeCamera();
  camera.targetX = -100000;
  camera.targetY = 100000;
  clampCameraToLayout(camera, layout);
  assert.equal(camera.targetX, -48 + 500);
  assert.equal(camera.targetY, 48 - 400);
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
  assert.equal(camera.targetX, -48 + camera.viewWidth / (2 * camera.targetZoom));
}

{
  const camera = makeCamera();
  fitAllCamera(camera, layout, 40);
  assert.ok(camera.targetZoom >= camera.minZoom);
  assert.ok(camera.targetZoom <= camera.maxZoom);
  assert.ok(Math.abs(camera.targetX - layout.width / 2) < 0.001);
  assert.ok(Math.abs(camera.targetY + layout.height / 2) < 0.001);
}

console.log("Atlas camera: all checks passed.");
