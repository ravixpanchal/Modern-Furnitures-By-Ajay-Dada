/**
 * generate-manifest.mjs
 * ---------------------------------------------------------------
 * Scans the `furnitures/` folder (all 86 photos) and the
 * `furnitures_class/` folder (Bedroom, Customs, Kitchens,
 * "Living rooms", Wardrobe) and writes `manifest.json`, which the
 * website reads to build the hero slider, showcase strip,
 * categories and gallery — WITHOUT you having to type filenames
 * by hand.
 *
 * Usage:
 *   1. Put your 86 photos inside  ./furnitures/
 *   2. Put category photos inside ./furnitures_class/Bedroom/, etc.
 *   3. Run:  node generate-manifest.mjs
 *   4. Re-run it any time you add/remove photos.
 *
 * Requires Node.js 18+ (no extra packages needed).
 * If `ffmpeg` is installed it also writes small 720px copies into ./thumbs/
 * which the site uses for faster loading. Without it, originals are used.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { spawnSync } from "child_process";
import { createHash } from "crypto";

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|svg)$/i;
const ROOT = process.cwd();

const CLASS_DIR = "furnitures_class";

function listImages(relDir) {
  const abs = join(ROOT, relDir);
  try {
    return readdirSync(abs)
      .filter((f) => IMAGE_EXT.test(f) && statSync(join(abs, f)).isFile())
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => `${relDir}/${f}`.replace(/\\/g, "/"));
  } catch (err) {
    console.warn(`⚠️  Could not read "${relDir}" (${err.code}). Skipping.`);
    return [];
  }
}

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

// Makes a .webp copy next to a JPG or PNG and returns its path. The original
// stays on disk. Without ffmpeg (or if it fails) the original is used.
function toWebp(rel) {
  if (!/\.(jpe?g|png)$/i.test(rel)) return rel;
  const out = rel.replace(/\.[^.]+$/, ".webp");
  const src = join(ROOT, rel);
  const dest = join(ROOT, out);
  if (existsSync(dest) && statSync(dest).mtimeMs >= statSync(src).mtimeMs) return out;
  if (!hasFfmpeg) return existsSync(dest) ? out : rel;
  const run = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src,
    "-c:v", "libwebp", "-quality", "82", dest]);
  return run.status === 0 ? out : rel;
}

// exclude.json: photos to leave out, matched by file content so that copies in
// the category folders are left out too.
const fingerprint = (rel) => createHash("sha1").update(readFileSync(join(ROOT, rel))).digest("hex");
let excludedPaths = [];
try {
  excludedPaths = JSON.parse(readFileSync(join(ROOT, "exclude.json"), "utf8")).photos;
} catch (err) {
  if (err.code !== "ENOENT") throw err; // a typo must not silently publish hidden photos
}
const excluded = new Set(excludedPaths.filter((p) => existsSync(join(ROOT, p))).map(fingerprint));
const thumbPath = (rel) => `thumbs/${rel}`.replace(/\.[^.]+$/, ".webp");
let skipped = 0;

// converted to WebP, without duplicates from the conversion, minus exclusions
function publicImages(dir) {
  return [...new Set(listImages(dir).map(toWebp))].filter((rel) => {
    if (!excluded.has(fingerprint(rel))) return true;
    rmSync(join(ROOT, thumbPath(rel)), { force: true });
    skipped += 1;
    return false;
  });
}

const all = publicImages("furnitures");
const bg_images = publicImages("bg_images");

// Scan furnitures_class subfolders dynamically
let categoryFolders = [];
try {
  categoryFolders = readdirSync(join(ROOT, CLASS_DIR))
    .filter((f) => statSync(join(ROOT, CLASS_DIR, f)).isDirectory())
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
} catch (err) {
  console.warn(`⚠️  Could not read "${CLASS_DIR}" directory:`, err);
}

const categories = {};
for (const folder of categoryFolders) {
  categories[folder] = publicImages(`${CLASS_DIR}/${folder}`);
}

// Returns true when an up-to-date thumbnail exists for this image.
// Copies that save less than a quarter of the file size are not kept.
function ensureThumb(rel) {
  if (!/\.(jpe?g|png|webp)$/i.test(rel)) return false;
  const src = join(ROOT, rel);
  const out = join(ROOT, thumbPath(rel));
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) return true;
  if (!hasFfmpeg) return false;
  mkdirSync(dirname(out), { recursive: true });
  const run = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src,
    "-vf", "scale='min(720,iw)':-2", "-c:v", "libwebp", "-quality", "68", out]);
  if (run.status !== 0) return false;
  if (statSync(out).size > statSync(src).size * 0.75) {
    rmSync(out);
    return false;
  }
  return true;
}

// map of original path -> thumbnail path
const thumbs = {};
for (const rel of [...all, ...Object.values(categories).flat()]) {
  if (ensureThumb(rel)) thumbs[rel] = thumbPath(rel);
}

const manifest = {
  generatedAt: new Date().toISOString(),
  totalFurnitureImages: all.length,
  all,
  categories,
  bg_images,
  thumbs,
};

writeFileSync(join(ROOT, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log("✅ manifest.json written");
console.log(`   left out (exclude.json) ${skipped} files`);
console.log(`   thumbs/                ${Object.keys(thumbs).length} thumbnails`);
if (!hasFfmpeg) console.log("ℹ️  ffmpeg not found: new photos will load at full size.");
console.log(`   furnitures/            ${all.length} images`);
console.log(`   bg_images/             ${bg_images.length} images`);
for (const [label, imgs] of Object.entries(categories)) {
  console.log(`   furnitures_class/${label.padEnd(25)} ${imgs.length} images`);
}
if (all.length === 0) {
  console.log("\n⚠️  No images found in furnitures/. Add your 86 photos there and re-run this script.");
}
