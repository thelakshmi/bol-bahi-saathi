/* Generates the PWA icons from a single SVG source — run with
   `node scripts/generate-icons.mjs` after `npm i -D sharp`. */

import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const OUT = path.resolve("public/icons");

const source = (size, { safe = false } = {}) => {
  const scale = safe ? size / 512 : 1;
  const offset = safe ? size * 0.16 : 0;
  const unit = size / 512;
  const pad = offset;
  const r = (v) => (v + pad) / unit;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#235C44"/>
      <stop offset="1" stop-color="#123024"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.78" cy="0.16" r="0.7">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${size}" height="${size}" fill="url(#bg)" />
  <rect width="${size}" height="${size}" fill="url(#glow)" />

  <!-- mic capsule -->
  <rect x="${r(196)}" y="${r(96)}" width="${120 * scale * unit}" height="${190 * scale * unit}" rx="${60 * scale * unit}" fill="#F6F3EC"/>
  <!-- mic arc -->
  <path d="M ${r(150)} ${r(268)} a ${106 * scale * unit} ${106 * scale * unit} 0 0 0 ${212 * scale * unit} 0"
        fill="none" stroke="#F6F3EC" stroke-width="${30 * scale * unit}" stroke-linecap="round"/>
  <!-- stand -->
  <rect x="${r(241)}" y="${r(374)}" width="${30 * scale * unit}" height="${54 * scale * unit}" rx="${15 * scale * unit}" fill="#D97706"/>
  <rect x="${r(196)}" y="${r(418)}" width="${120 * scale * unit}" height="${30 * scale * unit}" rx="${15 * scale * unit}" fill="#D97706"/>

  <!-- accent coin -->
  <circle cx="${r(388)}" cy="${r(140)}" r="${52 * scale * unit}" fill="#D97706"/>
  <rect x="${r(362)}" y="${r(120)}" width="${52 * scale * unit}" height="${10 * scale * unit}" rx="${5 * scale * unit}" fill="#123024"/>
  <rect x="${r(362)}" y="${r(140)}" width="${52 * scale * unit}" height="${10 * scale * unit}" rx="${5 * scale * unit}" fill="#123024"/>
  <rect x="${r(362)}" y="${r(160)}" width="${52 * scale * unit}" height="${10 * scale * unit}" rx="${5 * scale * unit}" fill="#123024"/>
</svg>`;
};

await mkdir(OUT, { recursive: true });

const targets = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512, options: { safe: true } },
  { file: "apple-touch-icon.png", size: 180, options: { safe: true } },
  { file: "favicon-32.png", size: 32, options: { safe: true } },
];

for (const target of targets) {
  const svg = Buffer.from(source(target.size, target.options ?? {}));
  await sharp(svg, { density: 300 })
    .resize(target.size, target.size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT, target.file));
  console.log(`✓ ${target.file} (${target.size}x${target.size})`);
}
