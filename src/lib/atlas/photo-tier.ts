import type { ImageTierName } from "./image-config";

export type PhotoTier = ImageTierName | "blur";

export const PHOTO_TIERS: PhotoTier[] = [
  "blur",
  "thumb",
  "medium",
  "large",
  "full",
];

// Upper resolution (in device pixels) for each tier. Upgrades happen as soon
// as the next tier is needed, but downgrades require dropping well below the
// boundary so a pinch hovering around a threshold can't thrash between tiers.
export const PHOTO_TIER_MAX_PIXELS: Record<PhotoTier, number> = {
  blur: 64,
  thumb: 300,
  medium: 900,
  large: 1700,
  full: Number.POSITIVE_INFINITY,
};

export const PHOTO_TIER_DOWNGRADE_RATIO = 0.7;

export function selectPhotoTier(
  needed: number,
  current: PhotoTier | null,
): PhotoTier {
  if (current === null) {
    if (needed < PHOTO_TIER_MAX_PIXELS.blur) return "blur";
    if (needed < PHOTO_TIER_MAX_PIXELS.thumb) return "thumb";
    if (needed < PHOTO_TIER_MAX_PIXELS.medium) return "medium";
    if (needed < PHOTO_TIER_MAX_PIXELS.large) return "large";
    return "full";
  }

  let index = PHOTO_TIERS.indexOf(current);

  while (
    index < PHOTO_TIERS.length - 1 &&
    needed >= PHOTO_TIER_MAX_PIXELS[PHOTO_TIERS[index]]
  ) {
    index += 1;
  }

  while (
    index > 0 &&
    needed <
      PHOTO_TIER_MAX_PIXELS[PHOTO_TIERS[index - 1]] *
        PHOTO_TIER_DOWNGRADE_RATIO
  ) {
    index -= 1;
  }

  return PHOTO_TIERS[index];
}
