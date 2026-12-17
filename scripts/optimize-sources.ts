import { constants, promises as fs } from "node:fs";
import path from "node:path";
import exifr from "exifr";
import sharp from "sharp";

const ROOT = process.cwd();
const DEFAULT_SOURCE = "photos";
const DEFAULT_QUALITY = 82;
const DEFAULT_BACKUP = path.resolve(
  ROOT,
  "..",
  `${path.basename(ROOT)}-photos-backup`,
);
const JPEG_EXTENSIONS = new Set([".jpg", ".jpeg"]);

const METADATA_KEYS = [
  "DateTimeOriginal",
  "CreateDate",
  "DateTimeDigitized",
  "DateCreated",
  "MetadataDate",
  "ModifyDate",
  "OffsetTimeOriginal",
  "OffsetTimeDigitized",
  "OffsetTime",
  "Make",
  "Model",
  "LensModel",
  "Lens",
  "FNumber",
  "ApertureValue",
  "ExposureTime",
  "ShutterSpeedValue",
  "ISO",
  "ISOSpeedRatings",
  "PhotographicSensitivity",
  "FocalLength",
  "FocalLengthIn35mmFormat",
  "ExposureBiasValue",
];

sharp.concurrency(2);

type Arguments = {
  source: string;
  quality: number;
  backup: string;
  concurrency: number;
  dryRun: boolean;
};

type Summary = {
  scanned: number;
  optimized: number;
  skipped: number;
  unsupported: number;
  beforeBytes: number;
  afterBytes: number;
};

function parseArgs(argv: string[]): Arguments {
  const args: Arguments = {
    source: DEFAULT_SOURCE,
    quality: DEFAULT_QUALITY,
    backup: DEFAULT_BACKUP,
    concurrency: 2,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--dry-run") args.dryRun = true;
    else if (value === "--source") args.source = argv[++index] ?? args.source;
    else if (value.startsWith("--source=")) args.source = value.slice("--source=".length);
    else if (value === "--backup") args.backup = argv[++index] ?? args.backup;
    else if (value.startsWith("--backup=")) args.backup = value.slice("--backup=".length);
    else if (value === "--quality") {
      args.quality = Number(argv[++index]) || DEFAULT_QUALITY;
    } else if (value.startsWith("--quality=")) {
      args.quality = Number(value.slice("--quality=".length)) || DEFAULT_QUALITY;
    } else if (value === "--concurrency") {
      args.concurrency = Number(argv[++index]) || 2;
    } else if (value.startsWith("--concurrency=")) {
      args.concurrency = Number(value.slice("--concurrency=".length)) || 2;
    } else if (value === "--help" || value === "-h") {
      console.log(
        [
          "Usage: tsx scripts/optimize-sources.ts [options]",
          "",
          "Recompresses JPEG source photos with mozjpeg while preserving metadata.",
          "Originals are copied to the backup folder before being replaced.",
          "",
          "  --source <dir>       Source folder (default: photos)",
          "  --quality <1-100>    JPEG quality (default: 82)",
          "  --backup <dir>       Backup folder for untouched originals",
          "  --concurrency <n>    Parallel workers (default: 2)",
          "  --dry-run            Report savings without writing files",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      console.warn(`Unknown argument: ${value}`);
    }
  }

  args.quality = Math.min(100, Math.max(1, args.quality));
  args.concurrency = Math.max(1, args.concurrency);
  return args;
}

async function walkJpegs(directory: string): Promise<string[]> {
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
        JPEG_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
      ) {
        files.push(absolute);
      }
    }
  }

  await walk(directory);
  return files.sort((a, b) => a.localeCompare(b));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

async function parseMetadata(buffer: Buffer) {
  const parsed = await exifr
    .parse(buffer, {
      tiff: true,
      exif: true,
      xmp: true,
      gps: false,
      reviveValues: false,
      translateValues: false,
    })
    .catch(() => ({}));
  return asRecord(parsed);
}

function firstMetadataDifference(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) {
  for (const key of METADATA_KEYS) {
    const a = before[key];
    const b = after[key];
    if (a === undefined && b === undefined) continue;
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      return `${key}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`;
    }
  }
  return null;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
) {
  const results = new Array<R>(items.length);
  let next = 0;

  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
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
  const backupDir = path.resolve(ROOT, args.backup);
  const files = await walkJpegs(sourceDir);

  const summary: Summary = {
    scanned: files.length,
    optimized: 0,
    skipped: 0,
    unsupported: 0,
    beforeBytes: 0,
    afterBytes: 0,
  };

  console.log(
    `Optimizing ${files.length} JPEG files at quality ${args.quality}` +
      (args.dryRun ? " (dry run)" : `; backups go to ${backupDir}`),
  );

  await mapLimit(files, args.concurrency, async (absolutePath) => {
    const relative = path.relative(sourceDir, absolutePath);
    const stat = await fs.stat(absolutePath);
    const source = await fs.readFile(absolutePath);
    const metadata = await sharp(source, { failOn: "none" }).metadata();

    summary.beforeBytes += source.length;

    if (metadata.format !== "jpeg") {
      summary.unsupported += 1;
      summary.afterBytes += source.length;
      console.log(`skipped   ${relative} (not JPEG: ${metadata.format ?? "unknown"})`);
      return;
    }

    const beforeExif = await parseMetadata(source);
    const optimized = await sharp(source, { failOn: "none" })
      .keepMetadata()
      .jpeg({ quality: args.quality, mozjpeg: true })
      .toBuffer();

    if (optimized.length >= source.length * 0.97) {
      summary.skipped += 1;
      summary.afterBytes += source.length;
      console.log(
        `skipped   ${relative} (already small: ${(source.length / 1024).toFixed(0)} KiB -> ${(optimized.length / 1024).toFixed(0)} KiB)`,
      );
      return;
    }

    const afterMetadata = await sharp(optimized, { failOn: "none" }).metadata();
    if (
      afterMetadata.width !== metadata.width ||
      afterMetadata.height !== metadata.height ||
      (afterMetadata.orientation ?? 1) !== (metadata.orientation ?? 1)
    ) {
      summary.skipped += 1;
      summary.afterBytes += source.length;
      console.warn(
        `skipped   ${relative} (dimensions or orientation changed)`,
      );
      return;
    }

    const afterExif = await parseMetadata(optimized);
    const difference = firstMetadataDifference(beforeExif, afterExif);
    if (difference) {
      summary.skipped += 1;
      summary.afterBytes += source.length;
      console.warn(`skipped   ${relative} (metadata changed: ${difference})`);
      return;
    }

    summary.afterBytes += optimized.length;
    const saved = source.length - optimized.length;
    console.log(
      `optimized ${relative} (${(source.length / 1024).toFixed(0)} -> ${(optimized.length / 1024).toFixed(0)} KiB, ${((saved / source.length) * 100).toFixed(0)}% smaller)`,
    );
    summary.optimized += 1;

    if (args.dryRun) return;

    const backupPath = path.join(backupDir, relative);
    await fs.mkdir(path.dirname(backupPath), { recursive: true });
    try {
      await fs.copyFile(absolutePath, backupPath, constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        throw new Error(
          `Backup already exists at ${backupPath}. Use a fresh --backup folder to avoid overwriting an existing original.`,
        );
      }
      throw error;
    }

    const temporary = `${absolutePath}.optimize-${process.pid}.tmp`;
    try {
      await fs.writeFile(temporary, optimized);
      await fs.chmod(temporary, stat.mode & 0o777);
      await fs.utimes(temporary, stat.atime, stat.mtime);
      await fs.rename(temporary, absolutePath);
    } catch (error) {
      await fs.rm(temporary, { force: true });
      throw error;
    }
  });

  const savedBytes = summary.beforeBytes - summary.afterBytes;
  console.log("");
  console.log(`Scanned:   ${summary.scanned}`);
  console.log(`Optimized: ${summary.optimized}`);
  console.log(`Skipped:   ${summary.skipped}`);
  console.log(
    `Size:      ${(summary.beforeBytes / 1048576).toFixed(1)} MiB -> ${(summary.afterBytes / 1048576).toFixed(1)} MiB (saved ${(savedBytes / 1048576).toFixed(1)} MiB)`,
  );

  if (summary.optimized > 0 && !args.dryRun) {
    console.log("Next: run `pnpm photos:generate` to rebuild generated outputs.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
