/**
 * Step C (part 2) — text to speech for Saathi's spoken reply.
 *
 * Sarvam `bulbul:v3` when a key is configured; otherwise the client speaks the
 * reply with `window.speechSynthesis` so there is always audio.
 *
 * `language` picks the Bulbul voice's language (`hi-IN` / `kn-IN` / `en-IN`);
 * without one the static env override — then Hinglish — applies.
 */

import { SARVAM_LANG, type Lang } from "@/lib/i18n";

const SARVAM_TTS_URL = process.env.SARVAM_TTS_URL ?? "https://api.sarvam.ai/text-to-speech";

export type TtsResult = { provider: "sarvam"; mime: string; base64: string } | null;

/**
 * Reply voice is a nicety — the ledger never depends on it — so while Sarvam
 * TTS cannot be reached, skip it entirely and let the client use
 * `window.speechSynthesis` instead of making every reply wait out an 8s
 * timeout. The first failure pays once; the next minute of replies is instant.
 */
let ttsUnavailableUntil = 0;
const TTS_COOLDOWN_MS = 60_000;

export async function synthesize(
  text: string,
  signal?: AbortSignal,
  language?: Lang,
): Promise<TtsResult> {
  const key = process.env.SARVAM_API_KEY;
  if (!key || !text.trim()) return null;
  if (Date.now() < ttsUnavailableUntil) return null;

  try {
    const response = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        language_code:
          (language ? SARVAM_LANG[language] : undefined) ??
          process.env.SARVAM_TTS_LANGUAGE ??
          "hi-IN",
        model: process.env.SARVAM_TTS_MODEL ?? "bulbul:v3",
        speaker: process.env.SARVAM_TTS_SPEAKER ?? "shubh",
        pace: 1.05,
      }),
      signal: AbortSignal.any([AbortSignal.timeout(8000), ...(signal ? [signal] : [])]),
    });
    if (!response.ok) {
      console.error(`[tts] sarvam HTTP ${response.status} — using the browser voice instead`);
      ttsUnavailableUntil = Date.now() + TTS_COOLDOWN_MS;
      return null;
    }

    const payload = (await response.json()) as { audios?: string[]; audio?: string[] };
    const base64 = payload.audios?.[0] ?? payload.audio?.[0];
    if (!base64) return null;

    return {
      provider: "sarvam",
      mime: process.env.SARVAM_TTS_CODEC === "mp3" ? "audio/mpeg" : "audio/wav",
      base64,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[tts] sarvam failed: ${detail} — using the browser voice instead`);
    ttsUnavailableUntil = Date.now() + TTS_COOLDOWN_MS;
    return null;
  }
}
