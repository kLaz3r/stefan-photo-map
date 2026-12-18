# Stefan Photo Map

A refined editorial photography atlas in light and dark themes. Photographs are arranged chronologically across a pannable, zoomable WebGL canvas. Camera settings live on the map; selecting a frame opens an immersive framed viewer with its metadata.

Built with Next.js, React Three Fiber, Tailwind CSS, Sharp, and exifr.

## Stack

- Next.js 16 (App Router, static export)
- React 19 + React Three Fiber + Three.js
- Tailwind CSS 4
- Instrument Serif for titles and Geist for metadata via `next/font`
- `yet-another-react-lightbox` for the full-screen viewer
- Sharp + exifr for the image pipeline
- Vercel for hosting (automatic deploys from `main`)

## Getting started

Requires Node.js 22 and pnpm 10.33.

```bash
pnpm install
pnpm dev
```

The dev server runs at `http://localhost:3000`.

## The photograph folder

Put originals in `photos/` at the project root. The folder may contain subfolders; the pipeline scans it recursively.

Supported formats: JPG, JPEG, PNG, WebP, TIFF.

> HEIC support depends on the Sharp/libvips build used by the host. For reliable results, export HEIC photos as JPEG before adding them.

## Photo workflow

```bash
# Optional: shrink large JPEG originals (backs up the untouched files first)
pnpm photos:optimize

# Process new/changed photos only
pnpm photos:generate

# Verify the committed generated data is current
pnpm photos:check

# Optional: remove outputs for photographs that no longer exist
pnpm photos:prune

# Verify the incremental pipeline (uses isolated fixtures)
pnpm photos:test

# Verify layout invariants
pnpm layout:test

# Verify atlas camera and zoom math
pnpm camera:test

# Verify photo resolution-tier selection
pnpm tiers:test

# Verify timeline grouping and sessions
pnpm timeline:test

# Verify photo metadata and SEO helpers
pnpm seo:test
```

When adding photos:

1. Add the originals to `photos/`.
2. Optionally run `pnpm photos:optimize` to recompress oversized JPEGs while preserving EXIF/XMP metadata. The untouched originals are backed up to `../stefan-photo-map-photos-backup` by default; pass `--backup <dir>` to choose another folder. Existing backups are never overwritten, so use a fresh backup folder if you re-run it.
3. Run `pnpm photos:generate`.
4. Commit `photos/`, `public/generated/`, `public/og.jpg`, `src/data/photos.manifest.json`, and `src/data/photos.generated.ts`.
5. Push to `main`; Vercel deploys the latest commit automatically.

The generator is hash-based. It hashes every source file and compares it with `src/data/photos.manifest.json`. Unchanged photos are skipped completely; only new, changed, or missing outputs are regenerated. Use `pnpm photos:generate -- --force` to regenerate all images, or `pnpm photos:generate -- --concurrency <n>` to change the number of image workers (default 4).

Generated assets live in content-hashed folders using the first 10 hex characters of the source hash:

```
public/generated/photos/{id}/{source-hash-prefix}/thumb.webp
public/generated/photos/{id}/{source-hash-prefix}/medium.webp
public/generated/photos/{id}/{source-hash-prefix}/large.webp
public/generated/photos/{id}/{source-hash-prefix}/full.webp
public/generated/photos/{id}/{source-hash-prefix}/og.jpg
```

The tiers are 256px `thumb`, 768px `medium`, 1536px `large`, and 2160px `full` (without enlarging smaller originals). Each photo also gets a 1200×630 JPEG Open Graph preview at `og.jpg`. A tiny 24px WebP is embedded as `blurDataURL`, and a dominant color is stored for the placeholder.

When no override provides a title or alt text, the generator creates an editorial fallback title from the season, time of day, and date (for example `Autumn Evening Study, 21 Oct 2023`) and a descriptive alt text including camera/lens metadata.

A changed photograph gets a new hash folder, so immutable caching stays safe. The old hash folder for that photograph is removed automatically. Metadata-only overrides update the manifest and generated TypeScript without regenerating the image files.

## Metadata overrides

Use `src/data/photos.overrides.json` for captions, alt text, hidden photographs, featured photographs, and manual metadata fixes.

```json
{
  "DSC02145.jpg": {
    "date": "2023-09-20T20:49:05",
    "title": "Evening Study in Brașov",
    "alt": "A warm evening street scene in Brașov",
    "featured": true,
    "hidden": false,
    "camera": "Sony α7 IV",
    "lens": "FE 35mm F1.4 GM",
    "aperture": 1.8,
    "shutter": 0.004,
    "iso": 400,
    "focalLength": 35,
    "focalLength35": 35,
    "exposureCompensation": -0.3
  }
}
```

Keys can be the path relative to `photos/`, the filename, or the generated photo id. Supported fields are `date`, `title`, `alt`, `featured`, `hidden`, `camera`, `lens`, `aperture`, `shutter`, `iso`, `focalLength`, `focalLength35`, and `exposureCompensation`. Dates accept ISO-like or EXIF-style timestamps; dates created by `date` overrides use `dateSource: "manual"`.

Individual `title` and `alt` overrides take priority over generated metadata and are used in photo page headings and titles, Open Graph/Twitter previews, image alt attributes, and JSON-LD structured data. Canonical URLs and sitemap entries are built from each photo's stable id and `NEXT_PUBLIC_SITE_URL`.

The pipeline extracts available EXIF automatically. Missing fields are simply omitted from the UI. Dates fall back through EXIF, XMP, filename date, file date, and finally manual override. File-date fallbacks are persisted in the manifest so they stay stable when a fresh clone changes file modification times.

## Vercel

The repository includes a `vercel.json` configured for a **plain static deployment**:

- `framework: null`
- Build command: `pnpm build`
- Output directory: `out`
- Node.js: `22.x` (pinned in `package.json`)

This is important for Next.js static export. If Vercel uses its Next.js framework preset, it looks for `routes-manifest.json` inside `out/` and fails. `framework: null` makes Vercel run the build and serve `out/` as a normal static site.

If the Vercel project was already created with the Next.js preset or an Output Directory override, clear the Output Directory override or recreate the project after pulling this `vercel.json`.

The build command runs the incremental generator first. Because generated assets and the manifest are committed, old photographs are skipped during the Vercel build. If a new photograph was committed without its generated outputs, Vercel generates only that delta.

Pushes to `main` trigger a production deployment through the Vercel GitHub integration. The GitHub Actions workflow does not deploy; it only verifies the repository.

Set `NEXT_PUBLIC_SITE_URL` to the final production URL so canonical URLs, sitemap entries, and OpenGraph metadata use the correct domain. The fallback is `https://stefan-photo-map.vercel.app`.

`vercel.json` also sets immutable caching for `/generated/*`.

## Routes

- `/` — the atlas
- `/grid/` — a static, keyboard-friendly photographic index
- `/photo/{id}/` — a static per-photo page with its own title, metadata, JSON-LD, and Open Graph preview image

There is intentionally no About or Contact page. The site is photographic.

## Accessibility

- `/grid/` is a fully static fallback and accessible index.
- `/` contains a linked screen-reader index of every photograph with date and camera data.
- The atlas supports keyboard panning and zooming, with camera movement clamped to the atlas bounds.
- The bottom timeline navigates smoothly by year, month, day, and photography session.
- The full-screen photo viewer supports arrow-key previous/next navigation, `Home`/`End` for first/last, `+`/`-` zoom, scroll/pinch zoom, and `Esc` to close.
- The interface includes a persistent light/dark theme toggle available in the atlas, index, and photo page headers.
- `prefers-reduced-motion` disables CSS transitions and snaps camera movements instead of animating them.
- If WebGL cannot start, an index link is shown.

## Repository size

The repository contains both source originals and generated WebPs/OG previews, which makes a
fresh clone large. If the originals move to Git LFS or external storage, do that
as a deliberate history migration (for example with `git lfs migrate import`)
and coordinate the resulting force-push with anyone who has a clone.

## Verification

The `Verify` GitHub Actions workflow (`.github/workflows/verify.yml`) runs on every push and pull request:

```bash
pnpm photos:test
pnpm photos:check
pnpm layout:test
pnpm camera:test
pnpm tiers:test
pnpm timeline:test
pnpm seo:test
pnpm typecheck
pnpm lint
pnpm build
```

It does not deploy. Pushes to `main` are deployed automatically by Vercel.
