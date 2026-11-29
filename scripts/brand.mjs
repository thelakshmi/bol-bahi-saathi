/* Single source of truth for the brand artwork.
   Imported by scripts/generate-icons.mjs (PWA icons) and
   scripts/generate-assets.mjs (og image + favicons). */

export const BRAND = {
  forest: "#1B4332",
  forestDeep: "#123024",
  forestLift: "#235C44",
  cream: "#F6F3EC",
  canvas: "#FAF8F5",
  terracotta: "#D97706",
  ink: "#1F2937",
};

/** The app icon: mic capsule + arc on forest green, terracotta stand and coin. */
export function iconSvg(size, { safe = false } = {}) {
  const scale = safe ? size / 512 : 1;
  const offset = safe ? size * 0.16 : 0;
  const unit = size / 512;
  const pad = offset;
  const r = (v) => (v + pad) / unit;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${BRAND.forestLift}"/>
      <stop offset="1" stop-color="${BRAND.forestDeep}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.78" cy="0.16" r="0.7">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${size}" height="${size}" fill="url(#bg)" />
  <rect width="${size}" height="${size}" fill="url(#glow)" />

  <!-- mic capsule -->
  <rect x="${r(196)}" y="${r(96)}" width="${120 * scale * unit}" height="${190 * scale * unit}" rx="${60 * scale * unit}" fill="${BRAND.cream}"/>
  <!-- mic arc -->
  <path d="M ${r(150)} ${r(268)} a ${106 * scale * unit} ${106 * scale * unit} 0 0 0 ${212 * scale * unit} 0"
        fill="none" stroke="${BRAND.cream}" stroke-width="${30 * scale * unit}" stroke-linecap="round"/>
  <!-- stand -->
  <rect x="${r(241)}" y="${r(374)}" width="${30 * scale * unit}" height="${54 * scale * unit}" rx="${15 * scale * unit}" fill="${BRAND.terracotta}"/>
  <rect x="${r(196)}" y="${r(418)}" width="${120 * scale * unit}" height="${30 * scale * unit}" rx="${15 * scale * unit}" fill="${BRAND.terracotta}"/>

  <!-- accent coin -->
  <circle cx="${r(388)}" cy="${r(140)}" r="${52 * scale * unit}" fill="${BRAND.terracotta}"/>
  <rect x="${r(362)}" y="${r(120)}" width="${52 * scale * unit}" height="${10 * scale * unit}" rx="${5 * scale * unit}" fill="${BRAND.forestDeep}"/>
  <rect x="${r(362)}" y="${r(140)}" width="${52 * scale * unit}" height="${10 * scale * unit}" rx="${5 * scale * unit}" fill="${BRAND.forestDeep}"/>
  <rect x="${r(362)}" y="${r(160)}" width="${52 * scale * unit}" height="${10 * scale * unit}" rx="${5 * scale * unit}" fill="${BRAND.forestDeep}"/>
</svg>`;
}

/** Open Graph card (1200x630): headline, tagline and three sample utterances. */
export function ogSvg() {
  const w = 1200;
  const h = 630;
  const chip = (x, y, text, fill, fillOpacity, textFill) => {
    const width = Math.round(text.length * 12.4 + 56);
    return `<g>
      <rect x="${x}" y="${y}" width="${width}" height="52" rx="26" fill="${fill}" fill-opacity="${fillOpacity}"/>
      <text x="${x + width / 2}" y="${y + 33}" text-anchor="middle"
            font-family="'Segoe UI', 'DejaVu Sans', sans-serif" font-size="21"
            fill="${textFill}">${text}</text>
    </g>`;
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${BRAND.forestLift}"/>
      <stop offset="1" stop-color="${BRAND.forestDeep}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.12" r="0.75">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.14"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="1" stop-color="#F1ECE2"/>
    </linearGradient>
  </defs>

  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  <circle cx="1085" cy="540" r="240" fill="${BRAND.terracotta}" opacity="0.10"/>
  <circle cx="120" cy="600" r="200" fill="${BRAND.terracotta}" opacity="0.08"/>

  <!-- headline -->
  <text x="84" y="176" font-family="'Segoe UI', 'DejaVu Sans', sans-serif" font-size="82"
        font-weight="700" fill="${BRAND.cream}">Dukaan Saathi</text>
  <text x="84" y="238" font-family="'Segoe UI', 'DejaVu Sans', sans-serif" font-size="40"
        font-weight="600" fill="#F0B457">Aap boliye, Saathi likhega.</text>
  <text x="84" y="300" font-family="'Segoe UI', 'DejaVu Sans', sans-serif" font-size="30"
        fill="${BRAND.cream}" opacity="0.82">Voice-first udhaar ledger for India's kirana shops.</text>

  <!-- sample utterances -->
  ${chip(84, 344, `"Ramesh ko 340 udhaar do"`, BRAND.cream, 0.12, BRAND.cream)}
  ${chip(84, 412, "Which Ramesh? Shivaji Nagar or Station Road", BRAND.terracotta, 0.24, "#F6D9A8")}
  ${chip(84, 480, "Kavita ne 200 jama kiye  ·  Undo in 10s", BRAND.cream, 0.12, BRAND.cream)}

  <text x="84" y="576" font-family="'Segoe UI', 'DejaVu Sans', sans-serif" font-size="24"
        fill="${BRAND.cream}" opacity="0.6">udhaar · jama · balances — ek hi jagah</text>

  <!-- brand card with the app icon -->
  <g transform="translate(880,150)">
    <rect x="-14" y="-14" width="268" height="268" rx="56" fill="#FFFFFF" fill-opacity="0.10"/>
    <rect width="240" height="240" rx="44" fill="url(#card)"/>
    <g transform="translate(32,32)">
      <rect x="64" y="36" width="56" height="90" rx="28" fill="${BRAND.forest}"/>
      <path d="M 44 122 a 50 50 0 0 0 100 0" fill="none" stroke="${BRAND.forest}" stroke-width="14" stroke-linecap="round"/>
      <rect x="86" y="176" width="14" height="26" rx="7" fill="${BRAND.terracotta}"/>
      <rect x="64" y="196" width="56" height="14" rx="7" fill="${BRAND.terracotta}"/>
    </g>
  </g>
</svg>`;
}
