import assert from "node:assert/strict";
import {
  buildPhotoAlt,
  fallbackPhotoTitle,
} from "../src/lib/atlas/photo-metadata";
import {
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
  photoPagePath,
  photoTitle,
} from "../src/lib/atlas/seo";

assert.equal(fallbackPhotoTitle(null, "Undated"), "Untitled Study");
assert.equal(
  fallbackPhotoTitle("2023-10-21T19:37:57", "21 Oct 2023"),
  "Autumn Evening Study, 21 Oct 2023",
);
assert.equal(
  fallbackPhotoTitle("2024-01-01T12:00:00", "1 Jan 2024"),
  "Winter Afternoon Study, 1 Jan 2024",
);
assert.equal(
  fallbackPhotoTitle("2025-07-24T21:58:00", "24 Jul 2025"),
  "Summer Night Study, 24 Jul 2025",
);
assert.equal(
  fallbackPhotoTitle("2025-07-26T09:43:53", "26 Jul 2025"),
  "Summer Morning Study, 26 Jul 2025",
);
assert.equal(
  fallbackPhotoTitle("2025-07-26T03:10:00", "26 Jul 2025"),
  "Summer Night Study, 26 Jul 2025",
);

assert.equal(
  buildPhotoAlt({
    title: "Autumn Evening Study, 21 Oct 2023",
    date: "2023-10-21T19:37:57",
    dateLabel: "21 Oct 2023",
    camera: "Sony α7 IV",
    lens: "FE 35mm F1.4 GM",
    includeDate: false,
  }),
  "Autumn Evening Study, 21 Oct 2023 — photograph by Stefan Nasturas (Sony α7 IV, FE 35mm F1.4 GM).",
);
assert.equal(
  buildPhotoAlt({
    title: "Evening Study in Brașov",
    date: "2023-09-20T20:49:16",
    dateLabel: "20 Sep 2023",
    camera: null,
    lens: null,
    includeDate: true,
  }),
  "Evening Study in Brașov — photograph by Stefan Nasturas (20 Sep 2023).",
);
assert.equal(
  buildPhotoAlt({
    title: "Untitled Study",
    date: null,
    dateLabel: "Undated",
    camera: null,
    lens: null,
  }),
  "Untitled Study — photograph by Stefan Nasturas.",
);

assert.equal(
  photoTitle({ title: "Evening Study in Brașov", date: null, dateLabel: "Undated" }),
  "Evening Study in Brașov",
);
assert.equal(
  photoTitle({
    title: null,
    date: "2023-10-21T19:37:57",
    dateLabel: "21 Oct 2023",
  }),
  "Autumn Evening Study, 21 Oct 2023",
);

assert.equal(photoPagePath("dsc01900"), "/photo/dsc01900/");
assert.equal(photoPagePath("a b"), "/photo/a%20b/");
assert.equal(absoluteUrl("/photo/dsc01900/"), `${SITE_URL}/photo/dsc01900/`);
assert.equal(absoluteUrl("grid/"), `${SITE_URL}/grid/`);
assert.equal(SITE_URL.endsWith("/"), false);
assert.ok(SITE_NAME.length > 0);

console.log("Photo metadata and SEO: all checks passed.");
