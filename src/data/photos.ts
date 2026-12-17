import { generatedPhotos } from "./photos.generated";
import type { Photo } from "@/types/photo";

export const photos: Photo[] = [...generatedPhotos].sort((a, b) => {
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

export const photoCount = photos.length;

export const latestPhoto = photos[photos.length - 1] ?? null;

export const photoById = new Map(photos.map((photo) => [photo.id, photo]));

export const featuredPhotos = photos.filter((photo) => photo.featured);
