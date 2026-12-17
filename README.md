# Stefan Photo Map

A dark, editorial photography atlas. Photographs are arranged chronologically across a pannable, zoomable WebGL canvas. Camera settings live on the map; selecting a frame opens a full-screen view with its metadata.

Built with Next.js, React Three Fiber, Tailwind CSS, Sharp, and exifr.

## Stack

- Next.js 16 (App Router, static export)
- React 19 + React Three Fiber + Three.js
- Tailwind CSS 4
- `yet-another-react-lightbox` for the full-screen viewer
- Sharp + exifr for the image pipeline
- Vercel for hosting (manual deploys)

## Getting started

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
```

When adding photos:

1. Add the originals to `photos/`.
2. Optionally run `pnpm photos:optimize` to recompress oversized JPEGs while preserving EXIF/XMP metadata. The untouched originals are backed up to `../stefan-photo-map-photos-backup` by default; pass `--backup <dir>` to choose another folder.
3. Run `pnpm photos:generate`.
4. Commit `photos/`, `public/generated/`, `public/og.jpg`, `src/data/photos.manifest.json`, and `src/data/photos.generated.ts`.
5. Deploy on Vercel manually.

The generator is hash-based. It hashes every source file and compares it with `src/data/photos.manifest.json`. Unchanged photos are skipped completely; only new, changed, or missing outputs are regenerated.

Generated WebPs live in content-hashed folders:

```
public/generated/photos/{id}/{source-hash}/thumb.webp
public/generated/photos/{id}/{source-hash}/medium.webp
public/generated/photos/{id}/{source-hash}/large.webp
public/generated/photos/{id}/{source-hash}/full.webp
```

A changed photograph gets a new hash folder, so immutable caching stays safe. The old hash folder for that photograph is removed automatically.

## Metadata overrides

Use `src/data/photos.overrides.json` for captions, alt text, hidden photographs, featured photographs, and manual metadata fixes.

```json
{
  "DSC02145.jpg": {
    "date": "2023-09-20T20:49:05",
    "title": "Evening study",
    "alt": "A warm evening street scene in Brașov",
    "featured": true,
    "hidden": false,
    "camera": "Sony α7 IV",
    "lens": "FE 35mm F1.4 GM",
    "aperture": 1.8,
    "shutter": 0.004,
    "iso": 400,
    "focalLength": 35
  }
}
```

Keys can be the path relative to `photos/`, the filename, or the generated photo id.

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

Set `NEXT_PUBLIC_SITE_URL` to the final production URL so canonical URLs, sitemap entries, and OpenGraph metadata use the correct domain.

`vercel.json` also sets immutable caching for `/generated/*`.

## Routes

- `/` — the atlas
- `/grid/` — a static, keyboard-friendly photographic index
- `/photo/{id}/` — a static per-photo page with its own metadata and share image

There is intentionally no About or Contact page. The site is photographic.

## Accessibility

- `/grid/` is a fully static fallback and accessible index.
- `/` contains a linked screen-reader index of every photograph with date and camera data.
- The atlas supports keyboard panning and zooming, with camera movement clamped to the atlas bounds.
- `prefers-reduced-motion` disables CSS transitions and snaps camera movements instead of animating them.
- If WebGL cannot start, an index link is shown.

## Repository size

The repository contains both source originals and generated WebPs, which makes a
fresh clone large. If the originals move to Git LFS or external storage, do that
as a deliberate history migration (for example with `git lfs migrate import`)
and coordinate the resulting force-push with anyone who has a clone.

## Verification

An optional GitHub Actions workflow runs:

```bash
pnpm photos:test
pnpm photos:check
pnpm layout:test
pnpm camera:test
pnpm typecheck
pnpm lint
pnpm build
```

It does not deploy. Vercel deployments remain manual.
