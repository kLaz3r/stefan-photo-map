import type {
  AtlasChapter,
  AtlasLayout,
  LayoutPhoto,
  Photo,
} from "@/types/photo";
import { MONTH_NAMES } from "./timeline";

const COLUMN_WIDTH = 340;
const PHOTO_GAP = 30;
const COLUMN_GAP = 30;
const CHAPTER_GAP = 380;
const YEAR_LABEL_HEIGHT = 160;
const MAX_COLUMNS = 6;
const MAX_PHOTOS_PER_CHAPTER = 36;

const MARGIN = {
  left: 260,
  top: 300,
  right: 260,
  bottom: 260,
};

export type AtlasOrientation = "horizontal" | "vertical";

type LayoutOptions = {
  orientation?: AtlasOrientation;
};

type ChapterSource = {
  year: number | null;
  month: number | null;
  label: string;
  photos: Photo[];
};

function groupChapters(photos: Photo[]): ChapterSource[] {
  const groups = new Map<string, Photo[]>();

  for (const photo of photos) {
    // Group photographs by calendar month so the atlas reads like a diary
    // instead of one continuous strip of frames.
    const key = photo.date ? photo.date.slice(0, 7) : "undated";
    const group = groups.get(key);
    if (group) group.push(photo);
    else groups.set(key, [photo]);
  }

  const chapters: ChapterSource[] = [];
  for (const [key, group] of groups) {
    if (key === "undated") {
      chapters.push({
        year: null,
        month: null,
        label: "Undated",
        photos: group,
      });
      continue;
    }

    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(5, 7));
    const baseLabel = `${MONTH_NAMES[month - 1] ?? key} ${year}`;

    for (let index = 0; index < group.length; index += MAX_PHOTOS_PER_CHAPTER) {
      const slice = group.slice(index, index + MAX_PHOTOS_PER_CHAPTER);
      const part = index / MAX_PHOTOS_PER_CHAPTER + 1;
      chapters.push({
        year,
        month,
        label: part === 1 ? baseLabel : `${baseLabel} · ${part}`,
        photos: slice,
      });
    }
  }

  return chapters;
}

function chapterGaps(photoCount: number, columns: number) {
  const density = photoCount / Math.max(1, columns);
  return {
    photoGap: Math.round(Math.min(52, Math.max(26, 24 + density * 1.5))),
    columnGap: Math.round(Math.min(52, Math.max(30, 24 + columns * 3))),
  };
}

function stackHeight(
  heights: number[],
  from: number,
  to: number,
  photoGap: number,
) {
  let total = 0;
  for (let index = from; index < to; index += 1) {
    total += heights[index];
    if (index < to - 1) total += photoGap;
  }
  return total;
}

function splitColumns(
  heights: number[],
  columnCount: number,
  photoGap: number,
) {
  const count = heights.length;
  const columns = Math.max(1, Math.min(columnCount, count));
  const boundaries = [0];

  let start = 0;
  for (let column = 1; column < columns; column += 1) {
    const remainingColumns = columns - column + 1;
    const remainingHeight = stackHeight(heights, start, count, photoGap);
    const target = remainingHeight / remainingColumns;
    const minIndex = start + 1;
    const maxIndex = count - (columns - column);

    let bestIndex = minIndex;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let index = minIndex; index <= maxIndex; index += 1) {
      const height = stackHeight(heights, start, index, photoGap);
      const distance = Math.abs(height - target);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }

    boundaries.push(bestIndex);
    start = bestIndex;
  }

  boundaries.push(count);

  return boundaries
    .slice(0, -1)
    .map((from, index) => ({
      from,
      to: boundaries[index + 1],
    }));
}

export function buildAtlasLayout(
  photos: Photo[],
  options: LayoutOptions = {},
): AtlasLayout {
  const orientation = options.orientation ?? "horizontal";

  if (photos.length === 0) {
    return {
      photos: [],
      chapters: [],
      width: 0,
      height: 0,
      path: [],
    };
  }

  const sorted = [...photos].sort((a, b) => {
    if (a.date && b.date) {
      const byDate = a.date.localeCompare(b.date);
      if (byDate !== 0) return byDate;
    } else if (a.date) {
      return -1;
    } else if (b.date) {
      return 1;
    }
    return a.file.localeCompare(b.file);
  });

  const chapterSources = groupChapters(sorted);
  const chapters: AtlasChapter[] = [];
  const layoutPhotos: LayoutPhoto[] = [];
  const path: { x: number; y: number }[] = [];

  let cursorX = MARGIN.left;
  let cursorY = MARGIN.top;
  let maxRight = MARGIN.left;
  let maxBottom = MARGIN.top;
  let chronologicalOrder = 0;

  chapterSources.forEach((source, chapterIndex) => {
    const photosInChapter = source.photos;
    const heights = photosInChapter.map(
      (photo) => COLUMN_WIDTH / Math.max(photo.aspectRatio, 0.2),
    );
    const maxColumns = orientation === "vertical" ? 2 : MAX_COLUMNS;
    const columnCount =
      photosInChapter.length <= 1
        ? 1
        : Math.max(
            2,
            Math.min(maxColumns, Math.ceil(photosInChapter.length / 4)),
          );
    const { photoGap, columnGap } = chapterGaps(
      photosInChapter.length,
      columnCount,
    );
    const columns = splitColumns(heights, columnCount, photoGap);

    const chapterX = orientation === "vertical" ? MARGIN.left : cursorX;
    const chapterTop =
      orientation === "vertical"
        ? cursorY + YEAR_LABEL_HEIGHT
        : MARGIN.top;
    const chapterWidth =
      columns.length * COLUMN_WIDTH + (columns.length - 1) * columnGap;

    let chapterBottom = chapterTop;

    columns.forEach((range, columnIndex) => {
      const columnX = chapterX + columnIndex * (COLUMN_WIDTH + columnGap);
      let cursorY = chapterTop;

      for (let index = range.from; index < range.to; index += 1) {
        const photo = photosInChapter[index];
        const height = heights[index];

        const layoutPhoto: LayoutPhoto = {
          ...photo,
          x: columnX,
          y: cursorY,
          w: COLUMN_WIDTH,
          h: height,
          column: columnIndex,
          chapterIndex,
          order: chronologicalOrder,
        };

        layoutPhotos.push(layoutPhoto);
        photosInChapter[index] = layoutPhoto;
        path.push({
          x: columnX + COLUMN_WIDTH / 2,
          y: cursorY + height / 2,
        });

        chronologicalOrder += 1;
        cursorY += height + photoGap;
      }

      const columnHeight =
        range.to > range.from ? cursorY - photoGap - chapterTop : 0;
      chapterBottom = Math.max(chapterBottom, chapterTop + columnHeight);
    });

    const chapter: AtlasChapter = {
      year: source.year,
      month: source.month,
      label: source.label,
      x: chapterX,
      y: chapterTop,
      width: chapterWidth,
      height: chapterBottom - chapterTop,
      columns: columns.length,
      photoGap,
      columnGap,
      photos: photosInChapter as LayoutPhoto[],
      startIndex: layoutPhotos.length - photosInChapter.length,
      endIndex: layoutPhotos.length - 1,
    };

    chapters.push(chapter);
    maxBottom = Math.max(maxBottom, chapterBottom);
    maxRight = Math.max(maxRight, chapterX + chapterWidth);

    if (orientation === "horizontal") {
      cursorX += chapterWidth + CHAPTER_GAP;
    } else {
      cursorY = chapterBottom + CHAPTER_GAP;
    }
  });

  return {
    photos: layoutPhotos,
    chapters,
    width: maxRight + MARGIN.right,
    height:
      (orientation === "vertical" ? cursorY - CHAPTER_GAP : maxBottom) +
      MARGIN.bottom,
    path,
  };
}

export const ATLAS_METRICS = {
  COLUMN_WIDTH,
  PHOTO_GAP,
  COLUMN_GAP,
  CHAPTER_GAP,
  YEAR_LABEL_HEIGHT,
  MARGIN,
};
