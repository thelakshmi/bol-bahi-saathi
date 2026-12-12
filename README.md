# Dukaan Saathi

**Aap boliye, Saathi likhega.** A voice-first udhaar ledger for India's kirana shops — speak a sale or
a payment in your own code-mixed Hindi/English, and the entry lands in the khata with a spoken
confirmation.

Hackathon prototype built with **Next.js (App Router) · TypeScript · Tailwind CSS v4 · PWA**, deployable
on Vercel in one click. Mobile-first (a 480px phone column on desktop) with the warm kirana aesthetic:
cream canvas `#FAF8F5`, forest green `#1B4332`, terracotta `#D97706`.

> **Zero keys required.** With no API keys the app still runs end-to-end — browser speech recognition
> → deterministic local intent parser → browser speech synthesis, with the ledger in `localStorage`.
> Paste keys later to switch on Sarvam AI (speech) and Groq (intent) without touching a line of code.

---

## What it does

| Surface | What it does |
| --- | --- |
| **Header** | Store name, "Store Open" badge, and the **Voice Lock** pill (mic armed / muted) |
| **Summary card** | Total pending udhaar, today's udhaar given, today's cash received |
| **Customer khata** | Name, locality tag, last-transaction time, pending balance, one-tap **WhatsApp** reminder (`wa.me` link with a pre-filled Hinglish message) |
| **Transcript card** | Live transcript, parsed-action badge (`Self-Corrected → ₹430`), round-trip latency, one-tap replay |
| **Action bar** | A **type-in box** (same pipeline as speech), giant push-to-talk mic with a live waveform while recording, and one scrollable row of short sample phrases |
| **Add button** | A **+ Add** sheet for a new customer (name, mohalla, phone) or a hand-typed **udhaar/jama entry** — no voice needed |
| **Quick actions** | Two chips under the summary card — **🧾 New Bill** and **📦 Items & Stock** — each opening a full-screen sheet; the mic stays the hero |
| **New Bill sheet** | Tap items off the shelf, nudge quantities and rates, see **CGST + SGST** split live, then save as **cash / UPI / udhaar**. Udhaar bills write the khata row automatically. The receipt doubles as the success view with one-tap **WhatsApp send** (`wa.me` with the full bill text) and a **History** tab of past bills (`INV-0007` numbering) |
| **Items & Stock sheet** | Add or correct shelf items — name, unit (kg/l/pc/pkt…), price, stock and GST slab (0/5/12/18%) — with low-stock warnings and a seeded ten-item kirana shelf |
| **Undo** | Every write — spoken or typed — has a **10-second undo** with a draining countdown (bills are final by design, like a printed slip) |

### The conversation it handles

1. **"Shivaji Nagar waale Ramesh ko 340 rupees udhaar do"** → credit entry, spoken confirmation.
2. **"Ramesh ko 340 udhaar do"** → two Rameshs → *"Shivaji Nagar wale Ramesh ya Station Road wale Ramesh?"*
3. **"Ramesh ko 340… nahi, 430 udhaar do"** → mid-sentence self-correction, badge `Self-Corrected → ₹430`.
4. **"Kavita ne 200 jama kiye"** → payment, not credit.
5. **"Meena Devi ko udhaar do"** → customer held, amount asked: *"Meena Devi ke kitne rupaye?"* → next turn **"450"** completes the entry.
6. **"Aaj kitna udhaar gaya?"** / **"Meena ka baki kitna hai?"** → answered from the ledger.
7. **"नहीं, 430"** right after an entry → the entry just written is repaired, not duplicated.
8. Gibberish or silence → *"Awaaz saaf nahi aayi, please amount phir se boliye."*

---

## Architecture

```
Browser                                Next.js (App Router)
┌───────────────────────────┐          ┌──────────────────────────────────────────┐
│ DukaanApp (state, undo)   │          │ POST /api/voice-transaction              │
│  ├ StoreHeader / Summary  │          │                                          │
│  ├ KhataCard (+ WhatsApp) │  audio/  │  Step A — STT                            │
│  ├ TranscriptCard         │────────►│   Sarvam saaras:v4 (codemix)             │
│  └ ActionBar              │  text   │     └ fallback Groq whisper-large-v3-turbo│
│     ├ useVoicePipeline    │────────►│     └ fallback browser SpeechRecognition  │
│     │  MediaRecorder      │          │                                          │
│     │  or SpeechRecognition│         │  Step B — intent (strict JSON)           │
│     ├ AddSheet (typed)    │  reply  │   Groq qwen/qwen3.8-27b                    │
│     └ waveform canvas     │◄────────│     └ fallback lib/parser.ts (determinist.)│
│  speechSynthesis (TTS)    │  audio   │      · disambiguate two Rameshs          │
│  localStorage ledger      │          │      · mid-sentence correction            │
└───────────────────────────┘          │      · Devanagari transliteration        │
                                       │      · clarification / retry states      │
                                       │                                          │
                                       │  Step C — atomic write                   │
                                       │   Supabase RPC (add_transaction, …)       │
                                       │     └ fallback returned ledger (local)   │
                                       │                                          │
                                       │  Step D — spoken reply                   │
                                       │   Sarvam bulbul:v3 (base64 WAV)           │
                                       │     └ fallback speechSynthesis           │
                                       └──────────────────────────────────────────┘
Other routes: GET /api/ledger · GET/POST /api/undo · POST /api/customers · POST /api/entries · GET /api/capabilities · /manifest.webmanifest
```

Every step has a key-less fallback, so the demo path never dead-ends.

### Voice pipeline in detail

1. **Step A — STT.** With `SARVAM_API_KEY`: `POST https://api.sarvam.ai/speech-to-text`,
   `model=saaras:v4`, `mode=codemix` (Indic words stay in Devanagari), shop names passed as `keyterms`.
   On failure or a missing key: Groq `whisper-large-v3-turbo`; with no keys at all the browser's
   `SpeechRecognition` (`hi-IN`) transcribes and the text is posted instead.
2. **Step B — intent.** Groq `qwen/qwen3.8-27b` in JSON mode, validated field-by-field
   (an invented customer id or a missing amount is rejected). Otherwise `lib/parser.ts`: a
   deterministic parser handling `ADD_UDHAAR`, `RECEIVE_PAYMENT`, `CORRECT_ENTRY`, `QUERY_SUMMARY`,
   `NEEDS_CLARIFICATION` and `RETRY`, including spoken Hindi numbers (*teen sau chaalis* = 340),
   Devanagari transcripts, and first-name collisions. A half-answered question is carried over: the
   client keeps the held amount or customer and the next utterance completes it.
3. **Step C — write.** Supabase tables `customers` / `transactions` written through `security definer`
   RPCs (`add_transaction`, `correct_transaction`, `undo_transaction`, `recompute_balances`) so the
   stored balance can never drift from the transaction history. Without keys the updated ledger is
   returned to the browser and persisted in `localStorage` (explicitly demo-scoped).
4. **Step D — speak.** Hinglish confirmation → Sarvam `bulbul:v3` (speaker `shubh`, `hi-IN`) base64
   audio, falling back to `window.speechSynthesis`.

---

## Quick start (zero-key demo)

```sh
npm install
npm run dev
```

Open http://localhost:3000. The first screen is the login — tap **Continue with the demo shop**
(no account needed), then tap the mic and speak, tap a sample chip, or type into the box at the
bottom. Nothing else is required.

```sh
npm test          # vitest — parser, Hindi numbers/transliteration, ledger math
npm run typecheck # tsc --noEmit
npm run lint      # eslint + prettier
npm run build     # production build (Vercel artifact)

# with the dev server running: replay the whole voice flow over the API
node scripts/e2e-check.mjs

# regenerate brand artwork (sharp is a dev dependency)
node scripts/generate-icons.mjs   # public/icons/*
node scripts/generate-assets.mjs  # public/og.png, favicon.svg, favicon.ico
```

### Optional: real keys

```sh
cp .env.example .env.local
```

| Variable | Enables | Get it from |
| --- | --- | --- |
| `SARVAM_API_KEY` | Server STT (`saaras:v4`) + TTS (`bulbul:v3`) | [indus.sarvam.ai](https://indus.sarvam.ai/key-management) |
| `GROQ_API_KEY` | Intent model + Whisper STT fallback | [console.groq.com](https://console.groq.com/keys) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Shared persistence across devices | Supabase → Settings → API |

Every variable is optional and independently degrades: no Sarvam → Groq STT → browser recognition;
no Groq → local parser; no Supabase → local ledger. `/api/capabilities` reports what is active —
including a reachability probe for Supabase Auth, so keys that are set but unreachable (offline
laptop, blocked DNS) still boot into browser-local login instead of a dead end — and the transcript
card shows the stack per turn (`Brain · local rules` vs `Brain · qwen3.8-27b`). The login screen
itself always speaks English; the shop picks its regional language on the way in.

### Supabase setup

1. Create a project, open the **SQL editor**, paste [`supabase/schema.sql`](supabase/schema.sql) and run it.
   *(The schema lives here as a plain file — `supabase/migrations/` in this repo is managed by Lovable
   and is not edited by hand.)*
2. Copy the project URL + service role key into `.env.local`.
3. The first request auto-seeds the six demo customers and their week of transactions; `/api/ledger`
   seeds again if the tables are ever empty.

Tables: `customers` (name, Devanagari name, locality, phone) and `transactions`
(`credit` = udhaar given, `payment` = cash received), plus the billing pair — `items` (unit, price,
stock, GST slab) and `bills` (line items as JSON, subtotal/GST/total, `INV-0007` number, mode).
Balances are stored on `customers.balance` and mutated **only** inside the RPC functions: the
`apply_bill` function writes the bill, the stock counters and — for udhaar bills — the khata row
in one atomic call.

---

## Run with Docker

```sh
docker compose up --build
```

Open http://localhost:3000. No `.env` file and no API keys are needed — the container is
deliberately keyless, so it boots into the login screen with a one-tap **demo shop** button
(browser-local accounts), and behind it runs the demo stack: local rules parser, browser speech
synthesis, and a localStorage ledger. Every provider key is optional (see `.env.example`); add
Supabase keys later and the same screen becomes a real email + password login.

`.dockerignore` keeps `.env.local` and `node_modules` out of the image, so nothing local leaks in.

## Deploy to Vercel

1. Push to GitHub (`github.com/thelakshmi/bol-bahi-saathi`).
2. **vercel.com/new** → import the repo. The Next.js preset is auto-detected; `vercel.json` pins the
   build command.
3. Add the env vars from `.env.example` (or deploy key-less — the demo still works).
4. Every push to `main` deploys; every PR gets a preview URL.

The PWA manifest (`/manifest.webmanifest`), generated icons and `public/sw.js` make it installable on
Android/iOS home screens.

---

## Project structure

```
app/
  page.tsx                    # single screen, renders <DukaanApp/>
  layout.tsx  manifest.ts     # metadata + PWA manifest
  api/voice-transaction/      # Step A → B → C → D pipeline
  api/ledger · api/undo · api/capabilities
  api/customers · api/entries # hand-typed customer + manual udhaar/jama rows
  api/billing · api/billing/{item,bill} # shelf + GST bills (server recomputes totals)
components/                   # StoreHeader, SummaryCard, KhataCard, TranscriptCard,
                               # ActionBar, AddSheet, BillSheet, ItemsSheet, QuickActions,
                               # ConfirmSheet, DukaanApp, SwRegister
hooks/useVoicePipeline.ts     # MediaRecorder + SpeechRecognition capture, API round trip, TTS
hooks/useBilling.ts           # items + bill book state, localStorage shadow
lib/parser.ts                 # the zero-key brain (disambiguation, correction, clarification)
lib/hindi.ts                  # Devanagari transliteration + spoken-number parsing
lib/ai/{stt,intent,tts}.ts    # Sarvam / Groq adapters with fallbacks
lib/{ledger,storage,seed,billing}.ts # pure math, Supabase/local storage layer, demo seed, GST bill math
supabase/schema.sql           # tables + atomic RPC functions (paste into SQL editor)
tests/                        # vitest: parser, hindi, ledger, billing, routes, auth
scripts/                       # brand.mjs (artwork source), generate-icons,
                               # generate-assets (og/favicons), e2e-check
```

---

## Demo data & limitations

- Six believable kirana customers are seeded (including **two Rameshs** in different localities so
  disambiguation is visible immediately) plus seven days of transactions.
- Without Supabase, state lives in `localStorage` under `dukaan-saathi-ledger-v1` — **demo-scoped, not
  production financial storage**. Refresh persists; a private window keeps it in memory. Accounts
  are browser-local too (`dukaan-saathi-accounts-v1`, SHA-256-hashed) — with Supabase keys and a
  reachable auth API the login switches to server-mediated Supabase Auth. The shelf and bill book mirror the same way under
  `dukaan-saathi-billing-v1`, seeded with ten kirana items across the GST slabs.
- Speech recognition/synthesis is browser- and provider-dependent; there is no noise cancellation,
  no latency guarantee and no speaker verification in this prototype.
- Nothing is written to the khata without a parsed amount and an identified customer: uncertainty
  produces a clarifying question, never a wrong entry.
- The `screenshots/` folder holds the original pitch-deck captures of the earlier TanStack prototype;
  the app itself has since been rebuilt on Next.js.
