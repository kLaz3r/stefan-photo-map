import type { Photo } from "@/types/photo";

export type TimelineScale = "year" | "month" | "day" | "session";

export type TimelineEntry = {
  id: string;
  scale: TimelineScale;
  label: string;
  meta: string;
  count: number;
  photoIds: string[];
  year: number | null;
};

export type AtlasTimeline = Record<TimelineScale, TimelineEntry[]>;

export type TimelinePhoto = Pick<Photo, "id" | "date" | "file">;

export const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const SESSION_GAP_MS = 3 * 60 * 60 * 1000;

type DateParts = {
  year: number;
  yearKey: string;
  monthKey: string;
  dayKey: string;
  time: string | null;
  ms: number;
};

function sortPhotos(photos: readonly TimelinePhoto[]) {
  return [...photos].sort((a, b) => {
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
}

function parseDateParts(date: string | null): DateParts | null {
  if (!date) return null;
  const match = date.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4] ?? "0");
  const minutes = Number(match[5] ?? "0");
  const seconds = Number(match[6] ?? "0");

  return {
    year,
    yearKey: match[1],
    monthKey: `${match[1]}-${match[2]}`,
    dayKey: `${match[1]}-${match[2]}-${match[3]}`,
    time: match[4] ? `${match[4]}:${match[5]}` : null,
    // Use UTC with the wall-clock components so grouping is independent of
    // the viewer's local timezone and matches the stored photo timestamps.
    ms: Date.UTC(year, month - 1, day, hours, minutes, seconds),
  };
}

function frameCount(count: number) {
  return `${count} ${count === 1 ? "frame" : "frames"}`;
}

function yearLabel(key: string) {
  return key === "undated" ? "Undated" : key;
}

function monthLabel(key: string) {
  if (key === "undated") return "Undated";
  const [year, month] = key.split("-");
  return `${MONTH_NAMES[Number(month) - 1] ?? month} ${year}`;
}

function dayLabel(key: string) {
  if (key === "undated") return "Undated";
  const [year, month, day] = key.split("-");
  return `${Number(day)} ${MONTH_NAMES[Number(month) - 1] ?? month} ${year}`;
}

function buildBucketEntries(
  scale: "year" | "month" | "day",
  buckets: Map<string, TimelinePhoto[]>,
): TimelineEntry[] {
  return [...buckets.entries()].map(([key, bucketPhotos]) => {
    const year =
      key === "undated" ? null : Number(key.slice(0, 4));

    let label = key;
    if (scale === "year") label = yearLabel(key);
    else if (scale === "month") label = monthLabel(key);
    else label = dayLabel(key);

    return {
      id: key,
      scale,
      label,
      meta: frameCount(bucketPhotos.length),
      count: bucketPhotos.length,
      photoIds: bucketPhotos.map((photo) => photo.id),
      year,
    };
  });
}

function addToBucket(
  buckets: Map<string, TimelinePhoto[]>,
  key: string,
  photo: TimelinePhoto,
) {
  const bucket = buckets.get(key);
  if (bucket) bucket.push(photo);
  else buckets.set(key, [photo]);
}

export function buildAtlasTimeline(
  photos: readonly TimelinePhoto[],
): AtlasTimeline {
  const sorted = sortPhotos(photos);
  const years = new Map<string, TimelinePhoto[]>();
  const months = new Map<string, TimelinePhoto[]>();
  const days = new Map<string, TimelinePhoto[]>();
  const undatedPhotos: TimelinePhoto[] = [];

  const sessionDrafts: Array<{
    id: string;
    dayKey: string;
    startTime: string | null;
    year: number | null;
    lastMs: number;
    photos: TimelinePhoto[];
  }> = [];
  const sessionCountsByDay = new Map<string, number>();
  let currentSession: (typeof sessionDrafts)[number] | null = null;

  for (const photo of sorted) {
    const parts = parseDateParts(photo.date);
    if (!parts) {
      undatedPhotos.push(photo);
      addToBucket(years, "undated", photo);
      addToBucket(months, "undated", photo);
      addToBucket(days, "undated", photo);
      continue;
    }

    addToBucket(years, parts.yearKey, photo);
    addToBucket(months, parts.monthKey, photo);
    addToBucket(days, parts.dayKey, photo);

    if (
      !currentSession ||
      currentSession.dayKey !== parts.dayKey ||
      parts.ms - currentSession.lastMs > SESSION_GAP_MS
    ) {
      const ordinal = (sessionCountsByDay.get(parts.dayKey) ?? 0) + 1;
      sessionCountsByDay.set(parts.dayKey, ordinal);
      currentSession = {
        id: ordinal === 1 ? parts.dayKey : `${parts.dayKey}-${ordinal}`,
        dayKey: parts.dayKey,
        startTime: parts.time,
        year: parts.year,
        lastMs: parts.ms,
        photos: [],
      };
      sessionDrafts.push(currentSession);
    }

    currentSession.photos.push(photo);
    currentSession.lastMs = parts.ms;
  }

  const sessions: TimelineEntry[] = sessionDrafts.map((session) => ({
    id: session.id,
    scale: "session",
    label: dayLabel(session.dayKey),
    meta: [session.startTime, frameCount(session.photos.length)]
      .filter(Boolean)
      .join(" · "),
    count: session.photos.length,
    photoIds: session.photos.map((photo) => photo.id),
    year: session.year,
  }));

  if (undatedPhotos.length > 0) {
    sessions.push({
      id: "undated",
      scale: "session",
      label: "Undated",
      meta: frameCount(undatedPhotos.length),
      count: undatedPhotos.length,
      photoIds: undatedPhotos.map((photo) => photo.id),
      year: null,
    });
  }

  return {
    year: buildBucketEntries("year", years),
    month: buildBucketEntries("month", months),
    day: buildBucketEntries("day", days),
    session: sessions,
  };
}
