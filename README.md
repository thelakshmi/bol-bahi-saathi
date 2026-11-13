# DUKAAN SAATHI

**Aap boliye, Saathi likhega.** A voice-first daily khata for neighbourhood kirana shops — built for
the 90% of India's small shops that still run their udhaar on a paper register.

Hackathon prototype: React 19, TypeScript, TanStack Start (SSR), Tailwind CSS v4, Nitro.

![Dukaan Saathi dashboard](screenshots/01-dashboard.png)

---

## What it does

| Screen | What it shows |
| --- | --- |
| **Home** | Total outstanding, today's credit given, today's collection, customer count and the live ledger of today's entries |
| **Talk to Saathi** | Speak (or type) a sale or payment. Saathi drafts the entry, asks you to confirm it, and only then writes to the khata |
| **Khata** | Every customer with their running balance, plus a full per-customer transaction history |
| **Insights** | 7-day cashflow chart, top outstanding balances, and an "Ask your khata" box that answers from the ledger |

### The conversation loop

1. **"Ramesh ko 340 udhaar."** — two customers are called Ramesh, so Saathi asks which one.
2. **"Nahi, 430."** — the pending draft is corrected, not duplicated.
3. **"Suresh ne 200 diye."** — understood as a payment, not credit.
4. **"Meena ka baki kitna hai?"** — answered with Meena's real balance.
5. **"Aaj kitna udhaar gaya?"** — answered from today's entries only.

Every entry is a **draft first, a save second**: the amount, entry type and customer can be edited or
cancelled, and nothing is written to the khata until the shopkeeper confirms.

### Voice

- **Speech in** uses the browser's Web Speech API (`hi-IN`), so the mic works in Chrome/Edge without
  any key or backend. When the browser has no speech support, the same conversation runs from the
  clickable sample lines or the type-in box.
- **Speech out** uses the browser's speech synthesis, so Saathi answers out loud. It can be muted
  from the "Saathi bol raha hai" toggle on the voice screen.
- The parser understands Devanagari transliteration (*udhaar*, *diya*, *diye*, *jama*), spoken
  amounts (*sau rupaye* = ₹100), grouped amounts (*1,200*) and customer disambiguation by name or area.

---

## Run locally

```sh
bun install     # or: npm install
bun run dev     # or: npm run dev
```

Open the URL the dev server prints.

### Production build and preview

```sh
npx vite build                      # node-server preset -> .output
node .output/server/index.mjs       # preview the production bundle on :3000
```

To produce the exact artifact Vercel runs:

```sh
NITRO_PRESET=vercel npx vite build # -> .vercel/output (Build Output API v3)
```

---

## Deploy to Vercel

The build is already Vercel-ready: Nitro's `vercel` preset is selected automatically when `VERCEL=1`
is present (i.e. during a Vercel build) and emits `.vercel/output`.

1. Push this repo to GitHub (it already lives at `github.com/thelakshmi/bol-bahi-saathi`).
2. Go to **vercel.com/new** → import the repository.
3. Vercel detects the TanStack Start framework preset. The `vercel.json` in the repo pins
   `buildCommand: npm run build` and the install command, so nothing else has to be filled in.
4. Deploy. Every push to `main` produces a production deployment; every PR gets a preview URL.

Fallback settings if the framework preset is not detected: **Framework** `TanStack Start`,
**Build Command** `npm run build`, **Output Directory** `.vercel/output`, **Install Command**
`npm install`.

Lovable keeps working as before: inside a Lovable sandbox build the config package forces the
`cloudflare-module` preset, so the Lovable preview still deploys to Cloudflare Workers.

---

## Demo data and limitations

- Eight sample customers and seven days of trading (26 entries) are preloaded. The demo calendar is
  fixed (`dayOffset 0` = today), so the server render and the browser render always agree — no
  hydration flicker at midnight.
- Changes are stored in `localStorage` and persist after a refresh in the same browser. Use
  **Reset demo data** in the sidebar to restore the original sample ledger.
- Unsupported or incomplete phrases are never silently saved. A missing amount or an unknown
  customer produces a clarification, not a wrong entry.
- Speech recognition and synthesis are browser-provided. There is no Gnani Prisma v3.0 STT or
  Timbre v3.0 TTS connection, no speaker verification, no noise cancellation and no latency
  guarantee in this prototype.
- Data stays in the current browser. This is a demo, not a production ledger, multi-device service,
  accounting system or security-reviewed financial product.

## Screenshots

`/screenshots` holds the deck-ready captures (desktop + mobile) used in the pitch:
dashboard, voice conversation, draft review, customer khata and the 7-day cashflow chart.

## Future voice integration

The voice interaction is isolated from the ledger's confirmation and calculation flow. A real
provider (Gnani Prisma v3.0 for STT, Timbre v3.0 for TTS) can be connected behind an explicit
service adapter without changing the review-before-save behaviour. No provider keys or credentials
are included in this prototype.
