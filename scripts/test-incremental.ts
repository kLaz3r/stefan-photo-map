import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const TEST_ROOT = path.join(ROOT, ".photo-test");
const SOURCE = path.join(TEST_ROOT, "photos");
const PUBLIC = path.join(TEST_ROOT, "public", "generated", "photos");
const OVERRIDES = path.join(TEST_ROOT, "overrides.json");
const MANIFEST = path.join(TEST_ROOT, "photos.manifest.json");
const GENERATED = path.join(TEST_ROOT, "photos.generated.ts");

type Summary = {
  scanned: number;
  skipped: number;
  generated: number;
  pruned: number;
};

type ManifestPhoto = {
  hidden: boolean;
  metadataVersion?: number;
  outputs: Record<string, { width: number; height: number }>;
  og?: { width: number; height: number; webPath: string };
  photo: {
    id: string;
    title: string | null;
    alt: string;
    ogImage: string;
    date: string | null;
    featured: boolean;
    width: number;
    height: number;
    exif: {
      dateSource: string;
      focalLength: number | null;
      focalLength35: number | null;
    };
  };
};

type Manifest = {
  photos: Record<string, ManifestPhoto>;
};

const ENV = {
  ...process.env,
  PHOTO_PUBLIC_DIR: ".photo-test/public/generated/photos",
  PHOTO_MANIFEST_PATH: ".photo-test/photos.manifest.json",
  PHOTO_GENERATED_PATH: ".photo-test/photos.generated.ts",
  PHOTO_OVERRIDES_PATH: ".photo-test/overrides.json",
};

function parseSummary(output: string): Summary {
  const read = (label: string) => {
    const match = output.match(new RegExp(`${label}:\\s+(\\d+)`));
    assert.ok(match, `Missing "${label}" in generator output:\n${output}`);
    return Number(match[1]);
  };

  return {
    scanned: read("Scanned"),
    skipped: read("Skipped"),
    generated: read("Generated"),
    pruned: read("Pruned"),
  };
}

function runGenerator(args: string[] = []) {
  return execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/generate-photos.ts",
      "--source",
      ".photo-test/photos",
      "--overrides",
      ".photo-test/overrides.json",
      ...args,
    ],
    {
      cwd: ROOT,
      env: ENV,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
}

function runGeneratorExpectFailure(args: string[]) {
  try {
    runGenerator(args);
  } catch (error) {
    const status = (error as { status?: number }).status;
    assert.equal(status, 1, `Expected exit code 1, got ${String(status)}`);
    return;
  }
  assert.fail(`Expected generator to fail for args: ${args.join(" ")}`);
}

function generate(args: string[] = []) {
  return parseSummary(runGenerator(args));
}

async function makeImage(file: string, color: string, width = 900, height = 600) {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" fill="${color}"/>
      <circle cx="${width * 0.7}" cy="${height * 0.35}" r="${Math.min(width, height) * 0.16}" fill="#f2ede4" fill-opacity="0.18"/>
      <rect x="${width * 0.1}" y="${height * 0.8}" width="${width * 0.25}" height="6" fill="#f2ede4" fill-opacity="0.5"/>
    </svg>`,
  );

  await sharp(svg).jpeg({ quality: 82 }).toFile(file);
}

async function makeOrientedImage(file: string) {
  const width = 600;
  const height = 900;
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" fill="#3d4a63"/>
      <rect x="80" y="120" width="440" height="660" fill="#f2ede4" fill-opacity="0.15"/>
    </svg>`,
  );

  await sharp(svg)
    .jpeg({ quality: 82 })
    .withMetadata({ orientation: 6 })
    .toFile(file);
}

async function countFiles(directory: string) {
  let count = 0;
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) count += await countFiles(absolute);
    else count += 1;
  }
  return count;
}

async function hashDirectoriesFor(id: string) {
  const directory = path.join(PUBLIC, id);
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

async function readManifest() {
  return JSON.parse(await fs.readFile(MANIFEST, "utf8")) as Manifest;
}

async function main() {
  await fs.rm(TEST_ROOT, { recursive: true, force: true });
  await fs.mkdir(SOURCE, { recursive: true });
  await fs.writeFile(OVERRIDES, "{}\n");

  try {
    const originals: Array<[string, string, number?, number?]> = [
      ["2024-01-01-winter.jpg", "#24414f"],
      ["2024-02-02-rain.jpg", "#5b2d2a", 600, 900],
      ["2024-03-03-street.jpg", "#33452d"],
      ["2024-04-04-dusk.jpg", "#2a2546", 900, 900],
      ["2024-05-05-field.jpg", "#6b4d2b"],
    ];

    for (const [name, color, width, height] of originals) {
      await makeImage(path.join(SOURCE, name), color, width, height);
    }

    const first = generate();
    assert.deepEqual(first, {
      scanned: 5,
      skipped: 0,
      generated: 5,
      pruned: 0,
    });
    assert.equal(await countFiles(PUBLIC), 25);

    const firstManifest = await readManifest();
    const winter = firstManifest.photos["2024-01-01-winter.jpg"];
    assert.ok(winter, "Winter photo missing from manifest");
    assert.ok(
      winter.photo.title?.includes("2024"),
      "Default photo title should describe the moment and date",
    );
    assert.ok(
      winter.photo.alt.includes("photograph by Stefan Nasturas"),
      "Default alt text should describe the photograph",
    );
    assert.equal(winter.og?.width, 1200);
    assert.equal(winter.og?.height, 630);
    assert.equal(winter.photo.ogImage, winter.og?.webPath);

    const second = generate();
    assert.deepEqual(second, {
      scanned: 5,
      skipped: 5,
      generated: 0,
      pruned: 0,
    });

    await makeImage(path.join(SOURCE, "2024-06-06-new.jpg"), "#184848");
    await makeImage(path.join(SOURCE, "2024-07-07-new.jpg"), "#654321", 600, 900);

    const third = generate();
    assert.deepEqual(third, {
      scanned: 7,
      skipped: 5,
      generated: 2,
      pruned: 0,
    });

    const changedId = "2024-01-01-winter";
    const before = await hashDirectoriesFor(changedId);
    assert.equal(before.length, 1);

    await makeImage(path.join(SOURCE, "2024-01-01-winter.jpg"), "#7b3f22");
    const fourth = generate();
    assert.deepEqual(fourth, {
      scanned: 7,
      skipped: 6,
      generated: 1,
      pruned: 0,
    });

    const after = await hashDirectoriesFor(changedId);
    assert.equal(after.length, 1);
    assert.notEqual(after[0], before[0]);

    await fs.rm(path.join(SOURCE, "2024-07-07-new.jpg"));
    const fifth = generate(["--prune"]);
    assert.deepEqual(fifth, {
      scanned: 6,
      skipped: 6,
      generated: 0,
      pruned: 1,
    });

    // EXIF orientation should swap the source dimensions and produce a
    // correctly oriented full image.
    await makeOrientedImage(path.join(SOURCE, "2024-08-08-orientation.jpg"));
    const orientedRun = generate();
    assert.deepEqual(orientedRun, {
      scanned: 7,
      skipped: 6,
      generated: 1,
      pruned: 0,
    });
    const orientedManifest = await readManifest();
    const oriented = orientedManifest.photos["2024-08-08-orientation.jpg"];
    assert.ok(oriented, "Oriented photo missing from manifest");
    assert.ok(
      oriented.photo.width > oriented.photo.height,
      "Orientation 6 should produce a landscape photo",
    );
    assert.equal(oriented.outputs.full.width, oriented.photo.width);
    assert.equal(oriented.outputs.full.height, oriented.photo.height);

    // Overrides should update metadata without regenerating image files.
    const filesBeforeOverrides = await countFiles(PUBLIC);
    await fs.writeFile(
      OVERRIDES,
      JSON.stringify({
        "2024-02-02-rain.jpg": {
          title: "Rain study",
          alt: "A rain study on a dark street",
          featured: true,
          focalLength: 50,
        },
        "2024-03-03-street.jpg": {
          hidden: true,
        },
      }) + "\n",
    );
    const overrideRun = generate();
    assert.deepEqual(overrideRun, {
      scanned: 7,
      skipped: 0,
      generated: 0,
      pruned: 0,
    });
    assert.equal(
      await countFiles(PUBLIC),
      filesBeforeOverrides,
      "Metadata overrides must not regenerate image files",
    );
    const overrideManifest = await readManifest();
    const rain = overrideManifest.photos["2024-02-02-rain.jpg"];
    assert.equal(rain.photo.title, "Rain study");
    assert.equal(rain.photo.alt, "A rain study on a dark street");
    assert.equal(rain.photo.featured, true);
    assert.equal(rain.photo.exif.focalLength, 50);
    assert.equal(rain.photo.exif.focalLength35, null);
    assert.equal(
      overrideManifest.photos["2024-03-03-street.jpg"].hidden,
      true,
    );
    const generatedWithOverrides = await fs.readFile(GENERATED, "utf8");
    assert.ok(generatedWithOverrides.includes("Rain study"));
    assert.ok(
      !generatedWithOverrides.includes('"2024-03-03-street.jpg"'),
      "Hidden photos must not be emitted to the generated photo list",
    );

    // File-mtime dates must stay stable when processing is re-triggered after
    // the file's mtime changes (e.g. after a fresh clone).
    await makeImage(path.join(SOURCE, "undated-photo.jpg"), "#4a4a4a");
    const undatedRun = generate();
    assert.deepEqual(undatedRun, {
      scanned: 8,
      skipped: 7,
      generated: 1,
      pruned: 0,
    });
    const undatedBefore = (await readManifest()).photos["undated-photo.jpg"];
    assert.equal(undatedBefore.photo.exif.dateSource, "file");
    assert.ok(undatedBefore.photo.date, "Expected a file-date fallback");
    const newMtime = new Date("2020-01-01T00:00:00Z");
    await fs.utimes(
      path.join(SOURCE, "undated-photo.jpg"),
      newMtime,
      newMtime,
    );
    await fs.writeFile(
      OVERRIDES,
      JSON.stringify({
        "2024-02-02-rain.jpg": {
          title: "Rain study",
          alt: "A rain study on a dark street",
          featured: true,
          focalLength: 50,
        },
        "2024-03-03-street.jpg": {
          hidden: true,
        },
        "undated-photo.jpg": {
          title: "Undated study",
        },
      }) + "\n",
    );
    generate();
    const undatedAfter = (await readManifest()).photos["undated-photo.jpg"];
    assert.equal(
      undatedAfter.photo.date,
      undatedBefore.photo.date,
      "Stored file-mtime date must survive mtime changes",
    );
    assert.equal(undatedAfter.photo.title, "Undated study");

    // Stale overrides must fail --check.
    await fs.writeFile(OVERRIDES, "{}\n");
    runGeneratorExpectFailure(["--check"]);

    await generate();
    runGenerator(["--check"]);

    console.log("Incremental photo pipeline: all checks passed.");
  } finally {
    await fs.rm(TEST_ROOT, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
