import * as THREE from "three";

const loader = new THREE.TextureLoader();

export function loadPhotoTexture(url: string, withMipmaps: boolean) {
  return new Promise<THREE.Texture>((resolve, reject) => {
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
  });
}
