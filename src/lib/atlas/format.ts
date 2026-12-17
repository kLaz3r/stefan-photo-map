import type { Photo, PhotoExif } from "@/types/photo";

function trimDecimal(value: number, digits = 1) {
  return value
    .toFixed(digits)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*?)0+$/, "$1");
}

export function formatAperture(value: number | null) {
  if (!value || !Number.isFinite(value)) return null;
  return `ƒ/${trimDecimal(value, 1)}`;
}

export function formatShutter(value: number | null) {
  if (!value || !Number.isFinite(value) || value <= 0) return null;
  if (value >= 1) return `${trimDecimal(value, 1)}s`;
  const denominator = Math.round(1 / value);
  if (denominator <= 1) return `${trimDecimal(value, 2)}s`;
  return `1/${denominator}s`;
}

export function formatIso(value: number | null) {
  if (!value || !Number.isFinite(value)) return null;
  return `ISO ${Math.round(value)}`;
}

export function formatFocalLength(exif: PhotoExif) {
  const value = exif.focalLength35 ?? exif.focalLength;
  if (!value || !Number.isFinite(value)) return null;
  return `${trimDecimal(value, 0)}mm`;
}

export function formatExposureCompensation(value: number | null) {
  if (value === null || !Number.isFinite(value) || value === 0) return null;
  const sign = value > 0 ? "+" : "";
  return `${sign}${trimDecimal(value, 1)} EV`;
}

export function formatCamera(exif: PhotoExif) {
  if (exif.camera) return exif.camera;
  if (exif.cameraMake && exif.cameraModel) {
    return `${exif.cameraMake} ${exif.cameraModel}`;
  }
  return exif.cameraMake ?? exif.cameraModel ?? null;
}

export function compactExif(photo: Photo) {
  const pieces = [
    formatFocalLength(photo.exif),
    formatAperture(photo.exif.aperture),
    formatShutter(photo.exif.shutter),
    formatIso(photo.exif.iso),
  ].filter(Boolean);

  return pieces.join(" · ");
}

export function cameraExif(photo: Photo) {
  return formatCamera(photo.exif);
}

export function fullExif(photo: Photo) {
  const pieces = [
    formatAperture(photo.exif.aperture),
    formatShutter(photo.exif.shutter),
    formatIso(photo.exif.iso),
    formatFocalLength(photo.exif),
    formatExposureCompensation(photo.exif.exposureCompensation),
  ].filter(Boolean);

  return pieces.join("  ·  ");
}

export function formatDimensions(width: number, height: number) {
  return `${width} × ${height}`;
}
