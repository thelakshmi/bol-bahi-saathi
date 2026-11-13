# DUKAAN SAATHI

A mobile-first, voice-led daily khata prototype for neighbourhood kirana shops. It is a hackathon demo built with React, TypeScript, TanStack Start and Tailwind CSS.

## Run locally

This project uses Bun. Install Bun if needed, then run:

```sh
bun install
bun run dev
```

Open the local URL printed in the terminal. To create the deployable production build:

```sh
bun run build
```

The existing TanStack Start/Vite configuration emits a Cloudflare Worker build. For Vercel, use the Vercel TanStack Start preset or adapter for the project's installed TanStack/Nitro version and select the matching Vercel output preset before deploying; do not deploy the Cloudflare output as a Vercel artifact.

## Demo walkthrough

1. Open **Talk to Saathi** from the home screen or navigation.
2. Tap **“Ramesh ko 340 udhaar.”** The entry appears as a reviewable draft and is not saved yet.
3. Tap **“Nahi, 430.”** to correct that same draft. Confirm the ₹430 entry to update Ramesh's balance.
4. Tap **“Suresh ne 200 diye.”** and confirm the payment.
5. Tap the first-name-only customer example after entering “Ramesh ko 340 udhaar.” (both Ramesh records are offered for explicit selection).
6. Ask **“Aaj kitna udhaar gaya?”** to see totals calculated from today's dated entries.
7. Browse the customer khata and insights pages; balances and recent activity recalculate after confirmation.

You can also type a phrase in the voice screen. When the browser offers Web Speech Recognition, the microphone button requests Hindi (`hi-IN`) speech recognition. Otherwise, the clickable and typed sample phrases provide the complete simulated demo flow.

## Demo data and limitations

- Six sample customers and realistic sample transactions are preloaded in the browser.
- Demo changes are stored in `localStorage` and persist after refresh in the same browser. Use **Clear site data** in the browser to restart from the original sample ledger.
- A proposed transaction requires confirmation. Amounts can be edited, entry type changed, or cancelled; correction phrases update the pending draft rather than creating another transaction.
- Repeated first names require customer selection. Unsupported or incomplete phrases are not silently saved.
- Sample phrases simulate the conversation. Browser speech recognition is browser-provided and is not a Gnani integration. This demo includes no Gnani Prisma v3.0 STT or Timbre v3.0 TTS connection, speech synthesis, voice biometrics, speaker verification, noise cancellation, or latency guarantee.
- Data stays in the current browser; this is not a production ledger, multi-device service, accounting system, or security-reviewed financial product.

## Future voice integration

The voice interaction is isolated from the ledger's confirmation and calculation flow. A future integration can connect Gnani Prisma v3.0 speech recognition and Timbre v3.0 speech synthesis behind an explicit service adapter without changing the review-before-save behaviour. No provider keys or credentials are included in this prototype.