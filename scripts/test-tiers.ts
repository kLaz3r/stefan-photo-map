import assert from "node:assert/strict";
import {
  PHOTO_TIER_MAX_PIXELS,
  selectPhotoTier,
} from "../src/lib/atlas/photo-tier";

// Initial selection uses the tier boundaries directly.
assert.equal(selectPhotoTier(0, null), "blur");
assert.equal(selectPhotoTier(63.9, null), "blur");
assert.equal(selectPhotoTier(64, null), "thumb");
assert.equal(selectPhotoTier(299.9, null), "thumb");
assert.equal(selectPhotoTier(300, null), "medium");
assert.equal(selectPhotoTier(899.9, null), "medium");
assert.equal(selectPhotoTier(900, null), "large");
assert.equal(selectPhotoTier(1699.9, null), "large");
assert.equal(selectPhotoTier(1700, null), "full");
assert.equal(selectPhotoTier(5000, null), "full");

// Upgrades happen at the upper boundary of the current tier.
assert.equal(selectPhotoTier(63.9, "blur"), "blur");
assert.equal(selectPhotoTier(64, "blur"), "thumb");
assert.equal(selectPhotoTier(299.9, "thumb"), "thumb");
assert.equal(selectPhotoTier(300, "thumb"), "medium");
assert.equal(selectPhotoTier(899.9, "medium"), "medium");
assert.equal(selectPhotoTier(900, "medium"), "large");
assert.equal(selectPhotoTier(1699.9, "large"), "large");
assert.equal(selectPhotoTier(1700, "large"), "full");

// Multiple tiers can be crossed at once.
assert.equal(selectPhotoTier(2000, "blur"), "full");
assert.equal(selectPhotoTier(100, "full"), "thumb");

// Downgrades require dropping below the hysteresis band.
assert.equal(selectPhotoTier(64, "thumb"), "thumb");
assert.equal(
  selectPhotoTier(PHOTO_TIER_MAX_PIXELS.blur * 0.7, "thumb"),
  "thumb",
);
assert.equal(
  selectPhotoTier(PHOTO_TIER_MAX_PIXELS.blur * 0.7 - 0.1, "thumb"),
  "blur",
);
assert.equal(selectPhotoTier(250, "medium"), "medium");
assert.equal(selectPhotoTier(209.9, "medium"), "thumb");
assert.equal(selectPhotoTier(700, "large"), "large");
assert.equal(selectPhotoTier(629.9, "large"), "medium");
assert.equal(selectPhotoTier(1300, "full"), "full");
assert.equal(selectPhotoTier(1189.9, "full"), "large");

// Small fluctuations around a boundary may upgrade once, but must latch and
// not oscillate back and forth between tiers.
let tier = selectPhotoTier(899, null);
assert.equal(tier, "medium");
for (const needed of [901, 898, 902, 897, 905, 890]) {
  tier = selectPhotoTier(needed, tier);
  assert.equal(tier, "large");
}

console.log("Atlas photo tiers: all checks passed.");
