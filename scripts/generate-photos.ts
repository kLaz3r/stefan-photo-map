import { createHash } from "node:crypto";
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import exifr from "exifr";
import sharp from "sharp";
import {
  IMAGE_CONFIG_HASH,
  IMAGE_PIPELINE_VERSION,
  IMAGE_TIERS,
  type ImageTierName,
} from "../src/lib/atlas/image-config";
import type {
  Photo,
  PhotoDateSource,
  PhotoExif,
  PhotoSources,
} from "../src/types/photo";
import {
  buildPhotoAlt,
  fallbackPhotoTitle,
} from "../src/lib/atlas/photo-metadata";

const ROOT = process.cwd();
const DEFAULT_SOURCE = "photos";
const PUBLIC_PHOTOS_DIR = path.resolve(
  ROOT,
  process.env.PHOTO_PUBLIC_DIR ?? "public/generated/photos",
);
const MANIFEST_PATH = path.resolve(
  ROOT,
  process.env.PHOTO_MANIFEST_PATH ?? "src/data/photos.manifest.json",
);
const GENERATED_PATH = path.resolve(
  ROOT,
  process.env.PHOTO_GENERATED_PATH ?? "src/data/photos.generated.ts",
);
const OVERRIDES_PATH = path.resolve(
  ROOT,
  process.env.PHOTO_OVERRIDES_PATH ?? "src/data/photos.overrides.json",
);

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"]);
const IMAGE_EXTENSIONS_LABEL = "JPG, JPEG, PNG, WebP, TIFF";

sharp.concurrency(2);

const METADATA_VERSION = 2;

type Arguments = {
  source: string;
  overrides: string;
  check: boolean;
  force: boolean;
  prune: boolean;
  concurrency: number;
};

type PhotoOverride = {
  date?: string;
  title?: string;
  alt?: string;
  hidden?: boolean;
  featured?: boolean;
  camera?: string;
  lens?: string;
  aperture?: number;
  shutter?: number;
  iso?: number;
  focalLength?: number;
  focalLength35?: number;
  exposureCompensation?: number;
};

type Overrides = Record<string, PhotoOverride>;

type ManifestOutput = {
  webPath: string;
  width: number;
  height: number;
  bytes: number;
  hash: string;
};

type ManifestEntry = {
  source: string;
  id: string;
  sourceHash: string;
  sourceSize: number;
  pipelineVersion: number;
  configHash: string;
  metadataVersion?: number;
  hidden: boolean;
  outputs: Record<ImageTierName, ManifestOutput>;
  og?: ManifestOutput;
  photo: Photo;
};

type Manifest = {
  version: 1;
  pipelineVersion: number;
  metadataVersion?: number;
  configHash: string;
  sourceRoot: string;
  overridesHash: string;
  photos: Record<string, ManifestEntry>;
};

type SourceFile = {
  absolutePath: string;
  source: string;
  id: string;
  size: number;
};

type WorkItem = {
  source: SourceFile;
  sourceHash: string;
  entry: ManifestEntry | null;
  reason:
    | "unchanged"
    | "new"
    | "changed"
    | "config"
    | "metadata"
    | "override"
    | "missing-output";
  forceRegenerate: boolean;
};

type Summary = {
  scanned: number;
  skipped: number;
  generated: number;
  metadataUpdated: number;
  pruned: number;
  warnings: string[];
  changed: boolean;
};

function parseArgs(argv: string[]): Arguments {
  const args: Arguments = {
    source: DEFAULT_SOURCE,
    overrides: OVERRIDES_PATH,
    check: false,
    force: false,
    prune: false,
    concurrency: 4,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--check") args.check = true;
    else if (value === "--force") args.force = true;
    else if (value === "--prune") args.prune = true;
    else if (value === "--source") args.source = argv[++index] ?? args.source;
    else if (value.startsWith("--source=")) args.source = value.slice("--source=".length);
    else if (value === "--overrides") args.overrides = argv[++index] ?? args.overrides;
    else if (value.startsWith("--overrides=")) args.overrides = value.slice("--overrides=".length);
    else if (value === "--concurrency") args.concurrency = Number(argv[++index]) || 4;
    else if (value === "--help" || value === "-h") {
      console.log(
        [
          "Usage: tsx scripts/generate-photos.ts [options]",
          "",
          "  --source <dir>       Source folder (default: photos)",
          "  --overrides <file>   Overrides JSON (default: src/data/photos.overrides.json)",
          "  --check              Verify only; exit 1 when generated files are stale",
          "  --force              Regenerate every image",
          "  --prune              Delete outputs for source files that no longer exist",
          "  --concurrency <n>    Image workers (default: 4)",
          "",
          `Supported formats: ${IMAGE_EXTENSIONS_LABEL}`,
        ].join("\n"),
      );
      process.exit(0);
    } else {
      console.warn(`Unknown argument: ${value}`);
    }
  }

  return args;
}

function normalizeSlashes(value: string) {
  return value.split(path.sep).join("/");
}

function relativeSourceRoot(sourceDir: string) {
  const relative = path.relative(ROOT, sourceDir);
  return normalizeSlashes(relative || ".");
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "photo";
}

function hashFile(filePath: string) {
  return new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(filePath)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });
}

function hashBuffer(buffer: Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function fileExists(filePath: string) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

function outputFilePath(webPath: string) {
  const prefix = "/generated/photos/";
  const relative = webPath.startsWith(prefix)
    ? webPath.slice(prefix.length)
    : webPath.replace(/^\//, "");
  return path.join(PUBLIC_PHOTOS_DIR, relative);
}

async function walkImages(directory: string): Promise<string[]> {
  const files: string[] = [];

  async function walk(current: string) {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(absolute);
      } else if (
        entry.isFile() &&
        IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
      ) {
        files.push(absolute);
      }
    }
  }

  await walk(directory);
  return files.sort((a, b) => a.localeCompare(b));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function cleanText(value: unknown) {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\0/g, "").trim();
  if (
    !cleaned ||
    cleaned === "----" ||
    cleaned === "-" ||
    cleaned.toLowerCase() === "unknown" ||
    cleaned.toLowerCase() === "undefined"
  ) {
    return null;
  }
  return cleaned;
}

function firstValue(value: unknown) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function toNumber(value: unknown): number | null {
  const first = firstValue(value);
  if (typeof first === "number" && Number.isFinite(first)) return first;
  if (typeof first === "string") {
    const fraction = first.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (fraction) {
      const denominator = Number(fraction[2]);
      if (denominator !== 0) return Number(fraction[1]) / denominator;
    }
    const parsed = Number(first);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeDateValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const exifMatch = trimmed.match(
    /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/,
  );
  if (exifMatch) {
    return `${exifMatch[1]}-${exifMatch[2]}-${exifMatch[3]}T${exifMatch[4]}:${exifMatch[5]}:${exifMatch[6]}`;
  }

  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (isoMatch) {
    const time = isoMatch[4]
      ? `T${isoMatch[4]}:${isoMatch[5]}:${isoMatch[6] ?? "00"}`
      : "T12:00:00";
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}${time}`;
  }

  return null;
}

function validDate(value: string | null): value is string {
  if (!value) return false;
  const year = Number(value.slice(0, 4));
  return year >= 1970 && year <= new Date().getFullYear() + 1;
}

const MONTHS = [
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

function dateLabelFor(value: string | null) {
  if (!value) return "Undated";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "Undated";
  const month = MONTHS[Number(match[2]) - 1] ?? match[2];
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function yearFor(value: string | null) {
  if (!value) return null;
  const year = Number(value.slice(0, 4));
  return Number.isFinite(year) ? year : null;
}

function filenameDate(source: string) {
  const name = path.basename(source);
  const match = name.match(/(20\d{2})[-_]?(\d{2})[-_]?(\d{2})/);
  if (!match) return null;
  const value = `${match[1]}-${match[2]}-${match[3]}T12:00:00`;
  return validDate(value) ? value : null;
}

const CAMERA_NAMES: Record<string, string> = {
  "ILCE-7M4": "α7 IV",
  "ILCE-7M3": "α7 III",
  "ILCE-7RM5": "α7R V",
  "ILCE-7CM2": "α7C II",
  "ILCE-6700": "α6700",
  "ILCE-6000": "α6000",
  "ILCE-6400": "α6400",
};

function normalizeCamera(make: string | null, model: string | null) {
  const prettyMake = make
    ? make
        .replace(/^SONY$/i, "Sony")
        .replace(/^CANON$/i, "Canon")
        .replace(/^NIKON$/i, "Nikon")
        .replace(/^FUJIFILM$/i, "Fujifilm")
    : null;
  const prettyModel = model ? (CAMERA_NAMES[model] ?? model) : null;

  if (prettyMake && prettyModel) {
    if (prettyModel.toLowerCase().startsWith(prettyMake.toLowerCase())) {
      return prettyModel;
    }
    return `${prettyMake} ${prettyModel}`;
  }

  return prettyMake ?? prettyModel ?? null;
}

function resolveDate(data: Record<string, unknown>, source: string, mtime: Date) {
  const offset =
    cleanText(data.OffsetTimeOriginal) ??
    cleanText(data.OffsetTimeDigitized) ??
    cleanText(data.OffsetTime);

  const candidates: Array<{ value: unknown; source: PhotoDateSource }> = [
    { value: data.DateTimeOriginal, source: "exif" },
    { value: data.CreateDate, source: "exif" },
    { value: data.DateTimeDigitized, source: "exif" },
    { value: data.DateCreated, source: "xmp" },
    { value: data.MetadataDate, source: "xmp" },
    { value: data.ModifyDate, source: "exif" },
  ];

  for (const candidate of candidates) {
    const normalized = normalizeDateValue(candidate.value);
    if (validDate(normalized)) {
      return {
        value: offset ? `${normalized}${offset}` : normalized,
        source: candidate.source,
      };
    }
  }

  const filenameValue = filenameDate(source);
  if (validDate(filenameValue)) {
    return { value: filenameValue, source: "filename" as PhotoDateSource };
  }

  const modified = mtime.toISOString().slice(0, 19);
  if (validDate(modified)) {
    return { value: modified, source: "file" as PhotoDateSource };
  }

  return { value: null, source: "unknown" as PhotoDateSource };
}

function parseExif(
  data: Record<string, unknown>,
  source: string,
  mtime: Date,
): PhotoExif {
  const make = cleanText(data.Make);
  const model = cleanText(data.Model);
  const camera = normalizeCamera(make, model);
  const lens = cleanText(data.LensModel) ?? cleanText(data.Lens);
  const date = resolveDate(data, source, mtime);

  let aperture = toNumber(data.FNumber);
  if (aperture === null) {
    const apex = toNumber(data.ApertureValue);
    if (apex !== null) aperture = 2 ** (apex / 2);
  }

  let shutter = toNumber(data.ExposureTime);
  if (shutter === null) {
    const apex = toNumber(data.ShutterSpeedValue);
    if (apex !== null) shutter = 2 ** -apex;
  }

  const iso =
    toNumber(data.ISO) ??
    toNumber(data.ISOSpeedRatings) ??
    toNumber(data.PhotographicSensitivity);

  const focalLength =
    toNumber(data.FocalLength) ?? toNumber(data.FocalLengthIn35mmFormat);
  const focalLength35 = toNumber(data.FocalLengthIn35mmFormat);

  return {
    date: date.value,
    dateSource: date.source,
    cameraMake: make,
    cameraModel: model,
    camera,
    lens,
    aperture,
    shutter,
    iso,
    focalLength,
    focalLength35,
    exposureCompensation: toNumber(data.ExposureBiasValue),
    width: 0,
    height: 0,
  };
}

function applyOverrides(
  base: Photo,
  override: PhotoOverride | undefined,
  hiddenFromBase: boolean,
): { photo: Photo; hidden: boolean } {
  if (!override) {
    return { photo: base, hidden: hiddenFromBase };
  }

  const date =
    override.date !== undefined
      ? normalizeDateValue(override.date) ?? base.date
      : base.date;

  const exif: PhotoExif = {
    ...base.exif,
    date,
    dateSource: override.date ? "manual" : base.exif.dateSource,
    camera: override.camera ?? base.exif.camera,
    lens: override.lens ?? base.exif.lens,
    aperture: override.aperture ?? base.exif.aperture,
    shutter: override.shutter ?? base.exif.shutter,
    iso: override.iso ?? base.exif.iso,
    focalLength: override.focalLength ?? base.exif.focalLength,
    focalLength35:
      override.focalLength35 ??
      (override.focalLength !== undefined ? null : base.exif.focalLength35),
    exposureCompensation:
      override.exposureCompensation ?? base.exif.exposureCompensation,
  };

  const dateLabel = dateLabelFor(date);
  const title = override.title ?? fallbackPhotoTitle(date, dateLabel);
  const alt =
    override.alt ??
    buildPhotoAlt({
      title,
      date,
      dateLabel,
      camera: exif.camera,
      lens: exif.lens,
      includeDate: override.title !== undefined,
    });

  return {
    photo: {
      ...base,
      title,
      alt,
      date,
      year: yearFor(date),
      dateLabel,
      exif,
      featured: override.featured ?? base.featured,
    },
    hidden: override.hidden ?? hiddenFromBase,
  };
}

function dominantColorFromStats(stats: {
  dominant?: { r: number; g: number; b: number };
}) {
  const dominant = stats.dominant;
  if (!dominant) return "#14120f";
  const toHex = (value: number) => Math.round(value).toString(16).padStart(2, "0");
  return `#${toHex(dominant.r)}${toHex(dominant.g)}${toHex(dominant.b)}`;
}

async function generateOgImage(
  buffer: Buffer,
  id: string,
  sourceHash: string,
): Promise<ManifestOutput> {
  const shortHash = sourceHash.slice(0, 10);
  const outputDir = path.join(PUBLIC_PHOTOS_DIR, id, shortHash);
  await fs.mkdir(outputDir, { recursive: true });

  const data = await sharp(buffer, {
    failOn: "none",
    limitInputPixels: 100_000_000,
  })
    .rotate()
    .resize(1200, 630, { fit: "cover", position: "attention" })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();

  const webPath = `/generated/photos/${id}/${shortHash}/og.jpg`;
  await fs.writeFile(path.join(outputDir, "og.jpg"), data);

  return {
    webPath,
    width: 1200,
    height: 630,
    bytes: data.length,
    hash: hashBuffer(data).slice(0, 24),
  };
}

async function generateImageSet(
  buffer: Buffer,
  id: string,
  sourceHash: string,
  sourceWidth: number,
  sourceHeight: number,
) {
  const shortHash = sourceHash.slice(0, 10);
  const outputDir = path.join(PUBLIC_PHOTOS_DIR, id, shortHash);
  await fs.mkdir(outputDir, { recursive: true });

  const base = sharp(buffer, {
    failOn: "none",
    limitInputPixels: 100_000_000,
  }).rotate();

  const outputs = {} as Record<ImageTierName, ManifestOutput>;
  const sources = {} as PhotoSources;

  let fullWidth = sourceWidth;
  let fullHeight = sourceHeight;

  for (const tier of IMAGE_TIERS) {
    const { data, info } = await base
      .clone()
      .resize({
        width: tier.width,
        withoutEnlargement: true,
        fit: "inside",
      })
      .webp({ quality: tier.quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    const filePath = path.join(outputDir, `${tier.name}.webp`);
    await fs.writeFile(filePath, data);

    const webPath = `/generated/photos/${id}/${shortHash}/${tier.name}.webp`;
    sources[tier.name] = webPath;
    outputs[tier.name] = {
      webPath,
      width: info.width,
      height: info.height,
      bytes: data.length,
      hash: hashBuffer(data).slice(0, 24),
    };

    if (tier.name === "full") {
      fullWidth = info.width;
      fullHeight = info.height;
    }
  }

  const [lqipBuffer, stats, og] = await Promise.all([
    base.clone().resize(24).webp({ quality: 45 }).toBuffer(),
    base.clone().resize(64, 64, { fit: "inside" }).removeAlpha().stats(),
    generateOgImage(buffer, id, sourceHash),
  ]);

  return {
    outputs,
    sources,
    og,
    fullWidth,
    fullHeight,
    blurDataURL: `data:image/webp;base64,${lqipBuffer.toString("base64")}`,
    dominantColor: dominantColorFromStats(stats),
  };
}

async function removeOldOutputHashes(id: string, keepHash: string) {
  const idDir = path.join(PUBLIC_PHOTOS_DIR, id);
  let entries;
  try {
    entries = await fs.readdir(idDir, { withFileTypes: true });
  } catch {
    return;
  }

  await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name !== keepHash)
      .map((entry) =>
        fs.rm(path.join(idDir, entry.name), { recursive: true, force: true }),
      ),
  );
}

async function processPhoto(
  item: WorkItem,
  existing: Manifest | null,
  overrides: Overrides,
  summary: Summary,
): Promise<{ entry: ManifestEntry; changed: boolean; generated: boolean }> {
  const { source, sourceHash } = item;
  const sourcePath = source.absolutePath;
  const stat = await fs.stat(sourcePath);
  const buffer = await fs.readFile(sourcePath);
  const metadata = await sharp(buffer, { failOn: "none" }).metadata();
  const orientation = metadata.orientation ?? 1;
  const shouldSwap = orientation >= 5 && orientation <= 8;
  const sourceWidth = shouldSwap ? metadata.height ?? 0 : metadata.width ?? 0;
  const sourceHeight = shouldSwap ? metadata.width ?? 0 : metadata.height ?? 0;

  const exifData = await exifr
    .parse(buffer, {
      tiff: true,
      exif: true,
      xmp: true,
      gps: false,
      reviveValues: false,
      translateValues: false,
    })
    .catch(() => ({}));
  const parsedExif = parseExif(asRecord(exifData), source.source, stat.mtime);
  parsedExif.width = sourceWidth;
  parsedExif.height = sourceHeight;

  // File-mtime dates are not stable across fresh clones, so keep the date
  // recorded in the manifest while the source bytes remain unchanged.
  if (
    parsedExif.dateSource === "file" &&
    item.entry &&
    item.entry.sourceHash === sourceHash &&
    item.entry.photo.exif.dateSource === "file" &&
    item.entry.photo.date
  ) {
    parsedExif.date = item.entry.photo.date;
  }

  const override = overrides[source.source] ?? overrides[path.basename(source.source)] ?? overrides[source.id];

  const outputsExist = item.entry
    ? (
        await Promise.all(
          Object.values(item.entry.outputs).map((output) =>
            fileExists(outputFilePath(output.webPath)),
          ),
        )
      ).every(Boolean)
    : false;

  const canReuseImages =
    !item.forceRegenerate &&
    item.entry !== null &&
    item.entry.sourceHash === sourceHash &&
    item.entry.pipelineVersion === IMAGE_PIPELINE_VERSION &&
    item.entry.configHash === IMAGE_CONFIG_HASH &&
    outputsExist;

  if (canReuseImages && item.entry) {
    const dateLabel = dateLabelFor(parsedExif.date);
    const title = fallbackPhotoTitle(parsedExif.date, dateLabel);
    let og = item.entry.og;
    if (!og || !(await fileExists(outputFilePath(og.webPath)))) {
      og = await generateOgImage(buffer, source.id, sourceHash);
    }
    const base: Photo = {
      id: source.id,
      file: source.source,
      src: item.entry.photo.sources.full,
      width: item.entry.photo.width,
      height: item.entry.photo.height,
      aspectRatio: item.entry.photo.aspectRatio,
      alt: buildPhotoAlt({
        title,
        date: parsedExif.date,
        dateLabel,
        camera: parsedExif.camera,
        lens: parsedExif.lens,
        includeDate: false,
      }),
      title,
      date: parsedExif.date,
      year: yearFor(parsedExif.date),
      dateLabel,
      exif: {
        ...parsedExif,
        width: sourceWidth,
        height: sourceHeight,
      },
      sources: item.entry.photo.sources,
      ogImage: og.webPath,
      blurDataURL: item.entry.photo.blurDataURL,
      dominantColor: item.entry.photo.dominantColor,
      featured: false,
    };
    const { photo, hidden } = applyOverrides(base, override, false);
    const entry: ManifestEntry = {
      ...item.entry,
      metadataVersion: METADATA_VERSION,
      og,
      hidden,
      photo,
    };
    const changed = JSON.stringify(entry) !== JSON.stringify(item.entry);
    if (changed) summary.metadataUpdated += 1;
    return { entry, changed, generated: false };
  }

  const generated = await generateImageSet(
    buffer,
    source.id,
    sourceHash,
    sourceWidth,
    sourceHeight,
  );

  const date = parsedExif.date;
  const dateLabel = dateLabelFor(date);
  const fallbackTitle = fallbackPhotoTitle(date, dateLabel);

  const basePhoto: Photo = {
    id: source.id,
    file: source.source,
    src: generated.sources.full,
    width: generated.fullWidth,
    height: generated.fullHeight,
    aspectRatio: generated.fullWidth / Math.max(1, generated.fullHeight),
    alt: buildPhotoAlt({
      title: fallbackTitle,
      date,
      dateLabel,
      camera: parsedExif.camera,
      lens: parsedExif.lens,
      includeDate: false,
    }),
    title: fallbackTitle,
    date,
    year: yearFor(date),
    dateLabel,
    exif: {
      ...parsedExif,
      date,
      dateSource: parsedExif.dateSource,
    },
    sources: generated.sources,
    ogImage: generated.og.webPath,
    blurDataURL: generated.blurDataURL,
    dominantColor: generated.dominantColor,
    featured: override?.featured ?? false,
  };

  const { photo, hidden } = applyOverrides(
    basePhoto,
    override,
    override?.hidden ?? false,
  );

  const entry: ManifestEntry = {
    source: source.source,
    id: source.id,
    sourceHash,
    sourceSize: source.size,
    pipelineVersion: IMAGE_PIPELINE_VERSION,
    configHash: IMAGE_CONFIG_HASH,
    metadataVersion: METADATA_VERSION,
    hidden,
    outputs: generated.outputs,
    og: generated.og,
    photo,
  };

  await removeOldOutputHashes(source.id, sourceHash.slice(0, 10));
  summary.generated += 1;

  return { entry, changed: true, generated: true };
}

function sortPhotos(photos: Photo[]) {
  return photos.sort((a, b) => {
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

function generatedFileContents(entries: ManifestEntry[]) {
  const photos = sortPhotos(
    entries.filter((entry) => !entry.hidden).map((entry) => entry.photo),
  );

  const serialized = photos
    .map((photo) => {
      const json = JSON.stringify(photo, null, 2)
        .split("\n")
        .map((line) => `  ${line}`)
        .join("\n");
      return `${json},`;
    })
    .join("\n");

  return [
    "// This file is generated by scripts/generate-photos.ts. Do not edit manually.",
    'import type { Photo } from "../types/photo";',
    "",
    "export const generatedPhotos: Photo[] = [",
    serialized,
    "];",
    "",
  ].join("\n");
}

function manifestContents(entries: ManifestEntry[], overridesHash: string, sourceRoot: string) {
  const photos: Record<string, ManifestEntry> = {};
  for (const entry of [...entries].sort((a, b) => a.source.localeCompare(b.source))) {
    photos[entry.source] = entry;
  }

  return JSON.stringify(
    {
      version: 1,
      pipelineVersion: IMAGE_PIPELINE_VERSION,
      metadataVersion: METADATA_VERSION,
      configHash: IMAGE_CONFIG_HASH,
      sourceRoot,
      overridesHash,
      photos,
    } satisfies Manifest,
    null,
    2,
  ) + "\n";
}

async function writeAtomic(filePath: string, contents: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp-${process.pid}`;
  await fs.writeFile(temporary, contents, "utf8");
  await fs.rename(temporary, filePath);
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
) {
  const results = new Array<R>(items.length);
  let next = 0;

  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run()),
  );

  return results;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sourceDir = path.resolve(ROOT, args.source);
  const overridesPath = path.resolve(args.overrides);
  const sourceRoot = relativeSourceRoot(sourceDir);

  await fs.mkdir(sourceDir, { recursive: true });

  const existingManifest = await readJsonFile<Manifest | null>(MANIFEST_PATH, null);
  const existingPhotos =
    existingManifest && existingManifest.sourceRoot === sourceRoot
      ? existingManifest.photos
      : {};

  const overrides = await readJsonFile<Overrides>(overridesPath, {});
  const overridesHash = hashBuffer(Buffer.from(JSON.stringify(overrides))).slice(0, 24);

  const files = await walkImages(sourceDir);
  const usedIds = new Set<string>();
  const sources: SourceFile[] = [];

  for (const absolutePath of files) {
    const relativePath = normalizeSlashes(path.relative(sourceDir, absolutePath));
    const stat = await fs.stat(absolutePath);
    let id = slugify(relativePath);
    if (usedIds.has(id)) id = `${id}-${hashBuffer(Buffer.from(relativePath)).slice(0, 6)}`;
    usedIds.add(id);
    sources.push({
      absolutePath,
      source: relativePath,
      id,
      size: stat.size,
    });
  }

  const summary: Summary = {
    scanned: sources.length,
    skipped: 0,
    generated: 0,
    metadataUpdated: 0,
    pruned: 0,
    warnings: [],
    changed: false,
  };

  const workItems: WorkItem[] = await mapLimit(sources, 8, async (source) => {
    const sourceHash = await hashFile(source.absolutePath);
    const entry = existingPhotos[source.source] ?? null;
    const outputsExist = entry
      ? (
          await Promise.all(
            Object.values(entry.outputs).map((output) =>
              fileExists(outputFilePath(output.webPath)),
            ),
          )
        ).every(Boolean)
      : false;
    const ogExists = entry?.og
      ? await fileExists(outputFilePath(entry.og.webPath))
      : false;

    let reason: WorkItem["reason"] = "unchanged";
    if (args.force) reason = "changed";
    else if (!entry) reason = "new";
    else if (entry.sourceHash !== sourceHash) reason = "changed";
    else if (
      entry.pipelineVersion !== IMAGE_PIPELINE_VERSION ||
      entry.configHash !== IMAGE_CONFIG_HASH
    ) {
      reason = "config";
    } else if (!outputsExist) reason = "missing-output";
    else if (
      entry.metadataVersion !== METADATA_VERSION ||
      !entry.og ||
      !ogExists
    ) {
      reason = "metadata";
    } else if (existingManifest?.overridesHash !== overridesHash) {
      reason = "override";
    }

    return {
      source,
      sourceHash,
      entry,
      reason,
      forceRegenerate:
        reason === "changed" ||
        reason === "config" ||
        reason === "missing-output" ||
        args.force,
    };
  });

  const refreshedEntries: ManifestEntry[] = new Array(workItems.length);

  await mapLimit(workItems, Math.max(1, args.concurrency), async (item, index) => {
    const needsProcessing =
      item.reason !== "unchanged" ||
      existingManifest?.overridesHash !== overridesHash ||
      args.force;

    if (!needsProcessing && item.entry) {
      summary.skipped += 1;
      refreshedEntries[index] = item.entry;
      return;
    }

    if (args.check) {
      summary.changed = true;
      summary.warnings.push(
        `stale: ${item.source.source} (${item.reason})`,
      );
      if (item.entry) refreshedEntries[index] = item.entry;
      return;
    }

    const result = await processPhoto(
      item,
      existingManifest,
      overrides,
      summary,
    );

    if (result.generated) {
      console.log(`generated  ${item.source.source}`);
    } else if (result.changed) {
      console.log(`metadata   ${item.source.source}`);
    }

    refreshedEntries[index] = result.entry;
    if (result.changed) summary.changed = true;
  });

  const currentEntries = refreshedEntries.filter(Boolean);
  const currentSources = new Set(currentEntries.map((entry) => entry.source));
  const removedEntries = Object.values(existingPhotos).filter(
    (entry) => !currentSources.has(entry.source),
  );

  if (removedEntries.length > 0) {
    summary.changed = true;
    summary.warnings.push(
      `${removedEntries.length} source${removedEntries.length === 1 ? "" : "s"} no longer present`,
    );

    for (const entry of removedEntries) {
      if (args.prune && !args.check) {
        await fs.rm(path.join(PUBLIC_PHOTOS_DIR, entry.id), {
          recursive: true,
          force: true,
        });
        summary.pruned += 1;
      }
    }
  }

  const generatedContents = generatedFileContents(currentEntries);
  const manifestContentsValue = manifestContents(currentEntries, overridesHash, sourceRoot);
  const existingGenerated = await fs
    .readFile(GENERATED_PATH, "utf8")
    .catch(() => "");
  const existingManifestContents = await fs
    .readFile(MANIFEST_PATH, "utf8")
    .catch(() => "");

  if (existingGenerated !== generatedContents) summary.changed = true;
  if (existingManifestContents !== manifestContentsValue) summary.changed = true;

  if (args.check) {
    if (summary.changed || summary.generated > 0) {
      console.error(
        `Photo data is stale. Run "pnpm photos:generate" before committing.`,
      );
      for (const warning of summary.warnings.slice(0, 20)) {
        console.error(`  ${warning}`);
      }
      process.exit(1);
    }
    console.log(`Photo data is up to date (${summary.scanned} photos).`);
    return;
  }

  if (summary.changed || args.force) {
    await writeAtomic(GENERATED_PATH, generatedContents);
    await writeAtomic(MANIFEST_PATH, manifestContentsValue);
  }

  const ogPath = path.join(PUBLIC_PHOTOS_DIR, "..", "..", "og.jpg");
  if (
    !args.check &&
    (summary.changed || args.force || !(await fileExists(ogPath)))
  ) {
    const visiblePhotos = sortPhotos(
      currentEntries
        .filter((entry) => !entry.hidden)
        .map((entry) => entry.photo),
    );
    const featured = visiblePhotos.filter((photo) => photo.featured);
    const triptych = (
      featured.length >= 3 ? featured.slice(-3) : visiblePhotos.slice(-3)
    );

    if (triptych.length > 0) {
      const tileWidth = 360;
      const tileHeight = 480;
      const gap = 30;
      const totalWidth =
        triptych.length * tileWidth + (triptych.length - 1) * gap;
      const startX = Math.round((1200 - totalWidth) / 2);
      const startY = Math.round((630 - tileHeight) / 2);

      const composites = await Promise.all(
        triptych.map(async (photo, index) => {
          const buffer = await sharp(outputFilePath(photo.sources.full), {
            failOn: "none",
          })
            .resize(tileWidth, tileHeight, {
              fit: "cover",
              position: "attention",
            })
            .toBuffer();

          return {
            input: buffer,
            left: startX + index * (tileWidth + gap),
            top: startY,
          };
        }),
      );

      const outlines = triptych
        .map(
          (_, index) =>
            `<rect x="${startX + index * (tileWidth + gap) + 0.5}" y="${startY + 0.5}" width="${tileWidth - 1}" height="${tileHeight - 1}" fill="none" stroke="#f2ede4" stroke-opacity="0.16"/>`,
        )
        .join("");

      await fs.mkdir(path.dirname(ogPath), { recursive: true });
      await sharp({
        create: {
          width: 1200,
          height: 630,
          channels: 3,
          background: "#0b0a08",
        },
      })
        .composite([
          ...composites,
          {
            input: Buffer.from(
              `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
                ${outlines}
                <rect x="30" y="592" width="1140" height="1" fill="#c99a5b" fill-opacity="0.55"/>
              </svg>`,
            ),
            blend: "over",
          },
        ])
        .jpeg({ quality: 88, mozjpeg: true })
        .toFile(ogPath);
    }
  }

  console.log("");
  console.log(`Scanned:  ${summary.scanned}`);
  console.log(`Skipped:  ${summary.skipped}`);
  console.log(`Generated: ${summary.generated}`);
  console.log(`Metadata: ${summary.metadataUpdated}`);
  console.log(`Pruned:   ${summary.pruned}`);
  if (summary.warnings.length > 0) {
    console.log("Warnings:");
    for (const warning of summary.warnings.slice(0, 20)) {
      console.log(`  ${warning}`);
    }
  }
  if (summary.scanned === 0) {
    console.log(`No images found in ${sourceRoot}. Add photos and run again.`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
