import * as THREE from "three";

const loader = new THREE.TextureLoader();
const MAX_CONCURRENT_LOADS = 4;
let activeLoads = 0;
const loadQueue: Array<() => void> = [];

function runNextLoad() {
  while (activeLoads < MAX_CONCURRENT_LOADS && loadQueue.length > 0) {
    const start = loadQueue.shift();
    if (!start) return;
    activeLoads += 1;
    start();
  }
}

function scheduleLoad<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      task()
        .then(resolve, reject)
        .finally(() => {
          activeLoads -= 1;
          runNextLoad();
        });
    };
    loadQueue.push(start);
    runNextLoad();
  });
}

export function loadPhotoTexture(url: string, withMipmaps: boolean) {
  return scheduleLoad(
    () =>
      new Promise<THREE.Texture>((resolve, reject) => {
        loader.load(
          url,
          (texture) => {
            // The card shader writes straight to the display. Keeping the
            // texture in its source color space avoids an extra linear/sRGB
            // conversion.
            texture.colorSpace = THREE.NoColorSpace;
            texture.magFilter = THREE.LinearFilter;
            texture.minFilter = withMipmaps
              ? THREE.LinearMipmapLinearFilter
              : THREE.LinearFilter;
            texture.generateMipmaps = withMipmaps;
            texture.anisotropy = 4;
            texture.needsUpdate = true;
            resolve(texture);
          },
          undefined,
          (error) => reject(error),
        );
      }),
  );
}
