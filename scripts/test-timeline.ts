import assert from "node:assert/strict";
import { buildAtlasTimeline } from "../src/lib/atlas/timeline";

const photos = [
  { id: "e", file: "e.jpg", date: "2024-03-23T14:54:24" },
  { id: "b", file: "b.jpg", date: "2023-09-20T08:00:00" },
  { id: "g", file: "g.jpg", date: null },
  { id: "a", file: "a.jpg", date: "2023-09-18T20:38:17" },
  { id: "f", file: "f.jpg", date: "2024-03-23T14:55:00" },
  { id: "d", file: "d.jpg", date: "2023-09-20T13:00:00" },
  { id: "c", file: "c.jpg", date: "2023-09-20T09:30:00" },
];

const timeline = buildAtlasTimeline(photos);

assert.deepEqual(
  timeline.year.map((entry) => [entry.id, entry.label, entry.meta, entry.count]),
  [
    ["2023", "2023", "4 frames", 4],
    ["2024", "2024", "2 frames", 2],
    ["undated", "Undated", "1 frame", 1],
  ],
);

assert.deepEqual(
  timeline.month.map((entry) => [entry.id, entry.label, entry.count]),
  [
    ["2023-09", "Sep 2023", 4],
    ["2024-03", "Mar 2024", 2],
    ["undated", "Undated", 1],
  ],
);

assert.deepEqual(
  timeline.day.map((entry) => [entry.id, entry.label, entry.count]),
  [
    ["2023-09-18", "18 Sep 2023", 1],
    ["2023-09-20", "20 Sep 2023", 3],
    ["2024-03-23", "23 Mar 2024", 2],
    ["undated", "Undated", 1],
  ],
);

// Photos within three hours on the same day belong to one session; a larger
// gap starts a second session on that day.
assert.deepEqual(
  timeline.session.map((entry) => [
    entry.id,
    entry.label,
    entry.meta,
    entry.photoIds,
  ]),
  [
    ["2023-09-18", "18 Sep 2023", "20:38 · 1 frame", ["a"]],
    ["2023-09-20", "20 Sep 2023", "08:00 · 2 frames", ["b", "c"]],
    ["2023-09-20-2", "20 Sep 2023", "13:00 · 1 frame", ["d"]],
    ["2024-03-23", "23 Mar 2024", "14:54 · 2 frames", ["e", "f"]],
    ["undated", "Undated", "1 frame", ["g"]],
  ],
);

assert.equal(timeline.year[0].photoIds.length, 4);
assert.equal(timeline.year[0].year, 2023);
assert.equal(timeline.year[2].year, null);

const empty = buildAtlasTimeline([]);
assert.deepEqual(empty, { year: [], month: [], day: [], session: [] });

console.log("Atlas timeline: all checks passed.");
