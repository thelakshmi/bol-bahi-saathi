/* Regenerates the brand artwork outside the PWA icon set:
     public/og.png       Open Graph share card (1200x630)
     public/favicon.svg  vector favicon
     public/favicon.ico  48/32/16 PNG-in-ICO favicon
   Run with: node scripts/generate-assets.mjs
   (Artwork itself lives in scripts/brand.mjs.) */

import { writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { BRAND, iconSvg, ogSvg } from "./brand.mjs";

const OUT = (file) => path.resolve("public", file);

/** Wrap PNG buffers in a classic ICO container (PNG entries are valid since Vista). */
function toIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  let offset = 6 + 16 * entries.length;
  const directory = [];

  for (const entry of entries) {
    const item = Buffer.alloc(16);
    item.writeUInt8(entry.size >= 256 ? 0 : entry.size, 0); // width
    item.writeUInt8(entry.size >= 256 ? 0 : entry.size, 1); // height
    item.writeUInt8(0, 2); // palette count
    item.writeUInt8(0, 3); // reserved
    item.writeUInt16LE(1, 4); // colour planes
    item.writeUInt16LE(32, 6); // bits per pixel
    item.writeUInt32LE(entry.png.length, 8);
    item.writeUInt32LE(offset, 12);
    offset += entry.png.length;
    directory.push(item);
  }

  return Buffer.concat([header, ...directory, ...entries.map((entry) => entry.png)]);
}

/* --- Open Graph card ---------------------------------------------------- */
const og = await sharp(Buffer.from(ogSvg()), { density: 150 })
  .resize(1200, 630)
  .png({ compressionLevel: 9 })
  .toBuffer();
await writeFile(OUT("og.png"), og);
console.log(`✓ og.png (${og.length} bytes)`);

/* --- Vector favicon ----------------------------------------------------- */
const svg = iconSvg(64);
await writeFile(OUT("favicon.svg"), svg);
console.log("✓ favicon.svg");

/* --- ICO (48 / 32 / 16, full-bleed so the mic stays readable) ----------- */
const sizes = [48, 32, 16];
const entries = [];
for (const size of sizes) {
  const png = await sharp(Buffer.from(iconSvg(size)), { density: 300 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();
  entries.push({ size, png });
}
const ico = toIco(entries);
await writeFile(OUT("favicon.ico"), ico);
console.log(`✓ favicon.ico (${sizes.join("/")} · ${ico.length} bytes)`);

console.log(`Brand: forest ${BRAND.forest} · terracotta ${BRAND.terracotta}`);
