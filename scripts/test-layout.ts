import assert from "node:assert/strict";
import { ATLAS_METRICS, buildAtlasLayout } from "../src/lib/atlas/layout";
import { photos } from "../src/data/photos";

const layout = buildAtlasLayout(photos);

if (photos.length === 0) {
  assert.equal(layout.photos.length, 0);
  assert.equal(layout.chapters.length, 0);
  console.log("Atlas layout: empty library, all checks passed.");
  process.exit(0);
}

assert.equal(layout.photos.length, photos.length);
assert.equal(layout.path.length, photos.length);
assert.deepEqual(
  layout.photos.map((photo) => photo.id),
  photos.map((photo) => photo.id),
  "Layout order must stay chronological for the lightbox",
);
assert.equal(
  new Set(layout.photos.map((photo) => photo.id)).size,
  layout.photos.length,
);

for (const chapter of layout.chapters) {
  assert.ok(
    chapter.photos.length <= 36,
    `Chapter ${chapter.label} exceeds the 36-frame limit`,
  );
  assert.ok(chapter.columns >= 1, `Chapter ${chapter.label} has no columns`);
  assert.ok(
    chapter.columns <= chapter.photos.length,
    `Chapter ${chapter.label} has more columns than photographs`,
  );

  for (let column = 0; column < chapter.columns; column += 1) {
    assert.ok(
      chapter.photos.some((photo) => photo.column === column),
      `Chapter ${chapter.label} has an empty column ${column}`,
    );
  }

  const expectedWidth =
    chapter.columns * ATLAS_METRICS.COLUMN_WIDTH +
    (chapter.columns - 1) * chapter.columnGap;
  assert.equal(chapter.width, expectedWidth);
  assert.ok(chapter.photoGap >= 26 && chapter.photoGap <= 52);
  assert.ok(chapter.columnGap >= 30 && chapter.columnGap <= 52);

  if (chapter.year !== null) {
    assert.ok(
      chapter.label.startsWith(String(chapter.year)),
      `Chapter ${chapter.label} should be labeled by its year`,
    );
    for (const photo of chapter.photos) {
      assert.equal(
        photo.year,
        chapter.year,
        `Chapter ${chapter.label} mixes photographs from different years`,
      );
    }
  }

  for (const photo of chapter.photos) {
    assert.ok(photo.w > 0 && photo.h > 0);
    assert.ok(photo.x >= chapter.x);
    assert.ok(photo.x + photo.w <= chapter.x + chapter.width + 0.001);
  }
}

const chapterGaps = layout.chapters.map((chapter) => chapter.photoGap);
assert.ok(
  Math.max(...chapterGaps) > Math.min(...chapterGaps),
  "Photo spacing should adapt to chapter density",
);

assert.ok(layout.width > 0);
assert.ok(layout.height > 0);

const vertical = buildAtlasLayout(photos, { orientation: "vertical" });

assert.equal(vertical.photos.length, photos.length);
assert.equal(vertical.path.length, photos.length);
assert.deepEqual(
  vertical.photos.map((photo) => photo.id),
  photos.map((photo) => photo.id),
  "Vertical layout order must stay chronological",
);
assert.equal(
  vertical.photos[vertical.photos.length - 1].id,
  photos[photos.length - 1].id,
  "The newest photograph must be at the bottom",
);

for (let index = 1; index < vertical.chapters.length; index += 1) {
  assert.ok(
    vertical.chapters[index].y > vertical.chapters[index - 1].y,
    "Vertical chapters must stack downward",
  );
}

for (const chapter of vertical.chapters) {
  assert.ok(
    chapter.photos.length <= 36,
    `Vertical chapter ${chapter.label} exceeds the 36-frame limit`,
  );
  for (let column = 0; column < chapter.columns; column += 1) {
    assert.ok(
      chapter.photos.some((photo) => photo.column === column),
      `Vertical chapter ${chapter.label} has an empty column ${column}`,
    );
  }
}

console.log(
  `Atlas layout: ${layout.chapters.length} horizontal + ${vertical.chapters.length} vertical chapters, ${layout.photos.length} photographs, all checks passed.`,
);
