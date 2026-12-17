export const IMAGE_PIPELINE_VERSION = 1;

export const IMAGE_TIERS = [
  { name: "thumb", width: 256, quality: 72 },
  { name: "medium", width: 768, quality: 78 },
  { name: "large", width: 1536, quality: 82 },
  { name: "full", width: 2160, quality: 85 },
] as const;

export type ImageTierName = (typeof IMAGE_TIERS)[number]["name"];

export const IMAGE_TIER_NAMES = IMAGE_TIERS.map((tier) => tier.name) as ImageTierName[];

export const IMAGE_CONFIG_HASH = JSON.stringify({
  version: IMAGE_PIPELINE_VERSION,
  tiers: IMAGE_TIERS,
});

export function tierPath(id: string, hash: string, tier: ImageTierName) {
  return `/generated/photos/${id}/${hash}/${tier}.webp`;
}
