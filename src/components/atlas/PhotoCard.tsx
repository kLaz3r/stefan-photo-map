"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { LayoutPhoto } from "@/types/photo";
import { selectPhotoTier, type PhotoTier } from "@/lib/atlas/photo-tier";
import { loadPhotoTexture } from "@/lib/atlas/textures";

const SHADOW_PADDING = 12;
const EMPTY_TEXTURE = new THREE.DataTexture(
  new Uint8Array([0, 0, 0, 0]),
  1,
  1,
  THREE.RGBAFormat,
);
EMPTY_TEXTURE.needsUpdate = true;

const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexture;
  uniform vec2 uImageSize;
  uniform vec2 uPlaneSize;
  uniform float uRadius;
  uniform float uBorder;
  uniform float uShadowBlur;
  uniform float uShadowOpacity;
  uniform float uOpacity;
  uniform float uHasTexture;
  uniform float uHover;
  uniform vec3 uPlaceholderColor;
  uniform vec3 uBorderColor;

  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 p = (vUv - 0.5) * uPlaneSize;
    vec2 halfSize = uImageSize * 0.5;
    float d = sdRoundBox(p, halfSize, uRadius);
    float aa = max(fwidth(d), 0.001);

    vec2 shadowPoint = p + vec2(0.0, uShadowBlur * 0.42);
    float shadowDistance = sdRoundBox(shadowPoint, halfSize, uRadius);
    float shadow = (1.0 - smoothstep(-uShadowBlur, uShadowBlur, shadowDistance)) * uShadowOpacity;
    shadow *= mix(1.0, 1.3, uHover);

    float cardMask = 1.0 - smoothstep(-aa, aa, d);
    vec2 imageUv = (p / uImageSize) + 0.5;

    vec4 textureColor = texture2D(uTexture, imageUv);
    vec3 image = mix(uPlaceholderColor, textureColor.rgb, uHasTexture);
    image += vec3(0.018) * uHover;

    float borderBand = smoothstep(-uBorder - aa, -uBorder + aa, d) - smoothstep(-aa, aa, d);
    vec3 border = mix(uBorderColor, vec3(0.788, 0.604, 0.357), uHover);
    float borderAlpha = mix(0.42, 0.82, uHover);
    image = mix(image, border, max(borderBand, 0.0) * borderAlpha);

    vec3 color = mix(vec3(0.0), image, cardMask);
    float alpha = max(shadow * (1.0 - cardMask), cardMask * uOpacity);

    gl_FragColor = vec4(color, alpha);
  }
`;

type PhotoCardProps = {
  photo: LayoutPhoto;
  suppressClickRef: React.MutableRefObject<boolean>;
  onWake: () => void;
  onOpen: (photo: LayoutPhoto) => void;
  onHover: (photo: LayoutPhoto | null) => void;
};

type TextureState = {
  texture: THREE.Texture | null;
  // Tier of the texture currently bound to the shader.
  boundTier: PhotoTier | null;
  // Tier whose texture is currently being fetched, if any.
  pendingTier: PhotoTier | null;
  // Tier whose fetch failed, so it isn't retried every few frames.
  failedTier: PhotoTier | null;
  request: number;
};

export const PhotoCard = memo(function PhotoCard({
  photo,
  suppressClickRef,
  onWake,
  onOpen,
  onHover,
}: PhotoCardProps) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const hoveredRef = useRef(false);
  const textureState = useRef<TextureState>({
    texture: null,
    boundTier: null,
    pendingTier: null,
    failedTier: null,
    request: 0,
  });
  const fadeRef = useRef(1);
  // Start at 4 so the first frame performs the visibility check immediately.
  const frameRef = useRef(4);
  const offscreenSinceRef = useRef(0);
  const disposedRef = useRef(false);

  const { camera, size, gl, invalidate } = useThree();

  const planeWidth = photo.w + SHADOW_PADDING * 2;
  const planeHeight = photo.h + SHADOW_PADDING * 2;

  const geometry = useMemo(
    () => new THREE.PlaneGeometry(planeWidth, planeHeight),
    [planeHeight, planeWidth],
  );

  const uniforms = useMemo(
    () => ({
      uTexture: { value: EMPTY_TEXTURE as THREE.Texture },
      uImageSize: { value: new THREE.Vector2(photo.w, photo.h) },
      uPlaneSize: { value: new THREE.Vector2(planeWidth, planeHeight) },
      uRadius: { value: 6.5 },
      uBorder: { value: 1.5 },
      uShadowBlur: { value: 12 },
      uShadowOpacity: { value: 0.3 },
      uOpacity: { value: 1 },
      uHasTexture: { value: 0 },
      uHover: { value: 0 },
      uPlaceholderColor: {
        value: new THREE.Color(photo.dominantColor || "#14120f"),
      },
      uBorderColor: { value: new THREE.Color("#8b867e") },
    }),
    // The card dimensions are fixed for the lifetime of a photo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [uniforms],
  );

  useEffect(() => {
    const state = textureState.current;
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      state.request += 1;
      state.texture?.dispose();
      state.texture = null;
      state.boundTier = null;
      state.pendingTier = null;
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useEffect(() => {
    uniforms.uImageSize.value.set(photo.w, photo.h);
    uniforms.uPlaneSize.value.set(planeWidth, planeHeight);
    uniforms.uPlaceholderColor.value.set(photo.dominantColor || "#14120f");
  }, [
    photo.dominantColor,
    photo.h,
    photo.w,
    planeHeight,
    planeWidth,
    uniforms,
  ]);

  useFrame((_state, delta) => {
    if (disposedRef.current) return;

    const isHovered = hoveredRef.current;
    const currentHover = uniforms.uHover.value;
    const currentScale = groupRef.current?.scale.x ?? 1;
    const hoverActive =
      isHovered ||
      currentHover > 0.001 ||
      Math.abs(currentScale - 1) > 0.001;

    if (hoverActive) {
      const hoverTarget = isHovered ? 1 : 0;
      const hoverSmoothing = 1 - Math.exp(-12 * delta);
      const nextHover =
        hoverTarget === 0 && currentHover < 0.002
          ? 0
          : currentHover + (hoverTarget - currentHover) * hoverSmoothing;
      uniforms.uHover.value = nextHover;

      if (meshRef.current) {
        meshRef.current.renderOrder =
          isHovered || nextHover > 0.01 ? 2 : 0;
      }

      if (groupRef.current) {
        const targetScale = isHovered ? 1.055 : 1;
        const scaleSmoothing = 1 - Math.exp(-11 * delta);
        const nextScale =
          groupRef.current.scale.x +
          (targetScale - groupRef.current.scale.x) * scaleSmoothing;
        groupRef.current.scale.x =
          Math.abs(targetScale - nextScale) < 0.0005
            ? targetScale
            : nextScale;
        groupRef.current.scale.y = groupRef.current.scale.x;

        if (
          Math.abs(hoverTarget - nextHover) > 0.001 ||
          Math.abs(targetScale - groupRef.current.scale.x) > 0.0005
        ) {
          invalidate();
        }
      }
    }

    if (fadeRef.current < 1) {
      fadeRef.current = Math.min(1, fadeRef.current + delta * 4.5);
      uniforms.uOpacity.value = fadeRef.current;
      invalidate();
    }

    frameRef.current += 1;
    if (frameRef.current % 5 !== 0) return;

    const zoom = (camera as THREE.OrthographicCamera).zoom;
    const halfViewportWidth = size.width / (2 * zoom);
    const halfViewportHeight = size.height / (2 * zoom);
    const centerX = photo.x + photo.w / 2;
    const centerY = -(photo.y + photo.h / 2);
    const inView =
      centerX + photo.w / 2 > camera.position.x - halfViewportWidth - 160 &&
      centerX - photo.w / 2 < camera.position.x + halfViewportWidth + 160 &&
      centerY + photo.h / 2 > camera.position.y - halfViewportHeight - 160 &&
      centerY - photo.h / 2 < camera.position.y + halfViewportHeight + 160;

    if (meshRef.current) {
      meshRef.current.visible = inView;
    }

    if (!inView) {
      const now = performance.now();
      if (offscreenSinceRef.current === 0) offscreenSinceRef.current = now;

      // Release GPU textures that have been offscreen for a moment. The card
      // falls back to its dominant color and reloads the correct tier when it
      // re-enters the viewport.
      const current = textureState.current;
      if (
        now - offscreenSinceRef.current > 900 &&
        (current.boundTier !== null || current.pendingTier !== null)
      ) {
        current.request += 1;
        current.texture?.dispose();
        current.texture = null;
        current.boundTier = null;
        current.pendingTier = null;
        current.failedTier = null;
        uniforms.uTexture.value = EMPTY_TEXTURE;
        uniforms.uHasTexture.value = 0;
        uniforms.uOpacity.value = 1;
        fadeRef.current = 1;
        invalidate();
      }
      return;
    }

    offscreenSinceRef.current = 0;

    const dpr = Math.min(2, gl.getPixelRatio());
    const needed = photo.w * zoom * dpr;
    const state = textureState.current;
    const referenceTier = state.pendingTier ?? state.boundTier;
    const targetTier = selectPhotoTier(needed, referenceTier);

    if (targetTier === state.failedTier) return;

    if (targetTier === state.boundTier) {
      // Zoomed back to the tier already on screen; drop any in-flight fetch.
      if (state.pendingTier !== null) {
        state.request += 1;
        state.pendingTier = null;
      }
      return;
    }

    if (targetTier === state.pendingTier) return;

    state.pendingTier = targetTier;
    state.failedTier = null;
    const request = ++state.request;
    const url =
      targetTier === "blur" ? photo.blurDataURL : photo.sources[targetTier];

    loadPhotoTexture(url, targetTier === "thumb")
      .then((texture) => {
        if (disposedRef.current || request !== state.request) {
          texture.dispose();
          return;
        }

        const previous = state.texture;
        state.texture = texture;
        state.boundTier = targetTier;
        state.pendingTier = null;
        uniforms.uTexture.value = texture;
        uniforms.uHasTexture.value = 1;
        // Only fade in the very first texture. Resolution swaps while zooming
        // replace the texture in place, keeping the card fully opaque so it
        // doesn't flash or dip while a new tier downloads.
        if (previous === null) {
          fadeRef.current = 0;
          uniforms.uOpacity.value = 0;
        }
        previous?.dispose();
        invalidate();
      })
      .catch(() => {
        if (disposedRef.current || request !== state.request) return;
        state.pendingTier = null;
        state.failedTier = targetTier;
        // Keep the previous texture (or the dominant-color placeholder).
      });
  });

  const handleOpen = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    if (suppressClickRef.current) return;
    onOpen(photo);
  };

  return (
    <group
      ref={groupRef}
      position={[photo.x + photo.w / 2, -(photo.y + photo.h / 2), 0]}
    >
      <mesh
        ref={meshRef}
        geometry={geometry}
        material={material}
        onClick={handleOpen}
        onPointerOver={(event) => {
          event.stopPropagation();
          hoveredRef.current = true;
          gl.domElement.style.cursor = "pointer";
          onWake();
          onHover(photo);
          invalidate();
        }}
        onPointerOut={() => {
          hoveredRef.current = false;
          gl.domElement.style.cursor = "grab";
          onWake();
          onHover(null);
          invalidate();
        }}
      />
    </group>
  );
});
