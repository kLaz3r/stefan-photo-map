import type { Photo } from "@/types/photo";
import { fullExif } from "./format";
import { fallbackPhotoTitle } from "./photo-metadata";

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://stefan-photo-map.vercel.app";

export const SITE_URL = rawSiteUrl.replace(/\/+$/, "");
export const SITE_NAME = "Stefan Photography";
export const SITE_TITLE = "Photographic Atlas — Stefan Photography";
export const SITE_DESCRIPTION =
  "A chronological atlas of photographs by Stefan Nasturas. Pan, zoom, and follow the light through time.";

export function absoluteUrl(path: string) {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function photoTitle(
  photo: Pick<Photo, "title" | "date" | "dateLabel">,
) {
  return photo.title ?? fallbackPhotoTitle(photo.date, photo.dateLabel);
}

export function photoDescription(photo: Photo) {
  return [photo.alt, fullExif(photo)].filter(Boolean).join(" · ");
}

export function photoPagePath(id: string) {
  return `/photo/${encodeURIComponent(id)}/`;
}
