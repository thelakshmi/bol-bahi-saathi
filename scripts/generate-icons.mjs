/* Generates the PWA icons from scripts/brand.mjs — run with
   `node scripts/generate-icons.mjs` (sharp is already a dev dependency). */

import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import { iconSvg } from "./brand.mjs";

const OUT = path.resolve("public/icons");

await mkdir(OUT, { recursive: true });

const targets = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512, options: { safe: true } },
  { file: "apple-touch-icon.png", size: 180, options: { safe: true } },
  { file: "favicon-32.png", size: 32, options: { safe: true } },
];

for (const target of targets) {
  const svg = Buffer.from(iconSvg(target.size, target.options ?? {}));
  await sharp(svg, { density: 300 })
    .resize(target.size, target.size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT, target.file));
  console.log(`✓ ${target.file} (${target.size}x${target.size})`);
}
