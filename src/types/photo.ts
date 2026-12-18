export type PhotoDateSource =
  | "exif"
  | "xmp"
  | "filename"
  | "file"
  | "manual"
  | "unknown";

export type PhotoExif = {
  /** ISO-like local timestamp, e.g. 2025-07-24T18:12:00 */
  date: string | null;
  dateSource: PhotoDateSource;
  cameraMake: string | null;
  cameraModel: string | null;
  camera: string | null;
  lens: string | null;
  aperture: number | null;
  /** Shutter speed in seconds. */
  shutter: number | null;
  iso: number | null;
  /** Millimetres. */
  focalLength: number | null;
  /** 35mm-equivalent millimetres. */
  focalLength35: number | null;
  exposureCompensation: number | null;
  width: number;
  height: number;
};

export type PhotoSources = {
  thumb: string;
  medium: string;
  large: string;
  full: string;
};

export type Photo = {
  id: string;
  /** Relative path inside the source folder. */
  file: string;
  /** Full-size source for compatibility with image consumers. */
  src: string;
  width: number;
  height: number;
  aspectRatio: number;
  alt: string;
  title: string | null;
  date: string | null;
  year: number | null;
  dateLabel: string;
  exif: PhotoExif;
  sources: PhotoSources;
  blurDataURL: string;
  dominantColor: string;
  featured: boolean;
};

export type LayoutPhoto = Photo & {
  x: number;
  y: number;
  w: number;
  h: number;
  column: number;
  chapterIndex: number;
  order: number;
};

export type AtlasChapter = {
  year: number | null;
  month: number | null;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  columns: number;
  photoGap: number;
  columnGap: number;
  photos: LayoutPhoto[];
  startIndex: number;
  endIndex: number;
};

export type AtlasLayout = {
  photos: LayoutPhoto[];
  chapters: AtlasChapter[];
  width: number;
  height: number;
  path: { x: number; y: number }[];
};
