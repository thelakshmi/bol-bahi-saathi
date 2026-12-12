import type { Customer } from "@/lib/types";
import { SARVAM_LANG, WHISPER_LANG, type Lang } from "@/lib/i18n";

/**
 * Step A — Speech to text.
 *
 * Sarvam `saaras:v4` first (built for Indian code-mixing and street noise),
 * Groq `whisper-large-v3-turbo` as the fallback. Returns `null` when neither
 * provider has a key so the client can fall back to browser recognition.
 *
 * `language` is the shop's chosen language: it maps to each provider's own
 * code (`hi-IN` / `kn-IN` / `en-IN` for Sarvam, `hi` / `kn` / `en` for Whisper)
 * and wins over the static env override, which remains the fallback for
 * deployments that never send one.
 */

const SARVAM_URL = process.env.SARVAM_STT_URL ?? "https://api.sarvam.ai/speech-to-text";
const GROQ_URL =
  process.env.GROQ_TRANSCRIPTION_URL ?? "https://api.groq.com/openai/v1/audio/transcriptions";

export type SttResult = { text: string; provider: "sarvam" | "groq" } | null;

type AudioPayload = { data: string; mime: string };

function toBlob(audio: AudioPayload): Blob {
  const bytes = Buffer.from(audio.data, "base64");
  return new Blob([bytes], { type: audio.mime || "audio/webm" });
}

function fileName(mime: string) {
  const ext = mime.includes("wav")
    ? "wav"
    : mime.includes("mp3") || mime.includes("mpeg")
      ? "mp3"
      : mime.includes("ogg") || mime.includes("opus")
        ? "ogg"
        : mime.includes("mp4") || mime.includes("m4a")
          ? "m4a"
          : "webm";
  return `utterance.${ext}`;
}

async function withTimeout(signal: AbortSignal | undefined, ms: number) {
  return AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])]);
}

/** Provider failures must show up in the dev server / Vercel function logs. */
function logSttFailure(provider: string, detail: string) {
  console.error(`[stt] ${provider} failed: ${detail}`);
}

/**
 * First-leg cooldown: when Sarvam cannot even be reached (timeout, DNS,
 * refused) every later request would pay its full timeout again — with the
 * provider down, a shopkeeper's tenth utterance would be as slow as the first.
 * Cool down for a minute so repeat turns go straight to Groq; a request-level
 * 4xx never opens the breaker (that is our payload, not their service).
 */
let sarvamUnavailableUntil = 0;
const SARVAM_COOLDOWN_MS = 60_000;

function openSarvamCooldown(reason: string) {
  sarvamUnavailableUntil = Date.now() + SARVAM_COOLDOWN_MS;
  console.error(`[stt] sarvam cooling down ${SARVAM_COOLDOWN_MS / 1000}s — ${reason}`);
}

async function transcribeWithSarvam(
  audio: AudioPayload,
  customers: Customer[],
  signal: AbortSignal | undefined,
  language: Lang | undefined,
): Promise<string | null> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return null;
  if (Date.now() < sarvamUnavailableUntil) return null;

  const form = new FormData();
  form.append("file", toBlob(audio), fileName(audio.mime));
  form.append("model", process.env.SARVAM_STT_MODEL ?? "saaras:v4");
  // codemix keeps Indic words in Devanagari; `translit` is the Latin-only mode.
  form.append("mode", process.env.SARVAM_STT_MODE ?? "codemix");
  const languageCode = language ? SARVAM_LANG[language] : process.env.SARVAM_STT_LANGUAGE;
  if (languageCode) form.append("language_code", languageCode);
  // Bias recognition towards the shop's own customer names and localities.
  // Sarvam rejects the whole request on duplicates (two customers in one mohalla
  // is the normal case in a khata), so dedupe before sending.
  const keyterms = Array.from(
    new Set([
      ...customers.map((customer) => customer.name.trim()).filter(Boolean),
      ...customers.map((customer) => customer.locality.trim()).filter(Boolean),
    ]),
  ).slice(0, 50);
  if (keyterms.length) form.append("keyterms", JSON.stringify(keyterms));

  try {
    const response = await fetch(SARVAM_URL, {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
      // Kept short: the route must fit Vercel's 30s ceiling even when Sarvam
      // hangs and Groq has to take over.
      signal: await withTimeout(signal, 12_000),
    });
    if (!response.ok) {
      logSttFailure(
        "sarvam",
        `HTTP ${response.status} (${audio.mime}): ${(await response.text()).slice(0, 240)}`,
      );
      if (response.status >= 500) openSarvamCooldown(`HTTP ${response.status}`);
      return null;
    }
    const payload = (await response.json()) as { transcript?: string };
    const text = (payload.transcript ?? "").trim();
    if (!text) console.error(`[stt] sarvam returned an empty transcript (${audio.mime})`);
    return text || null;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    logSttFailure("sarvam", detail);
    openSarvamCooldown(detail);
    return null;
  }
}

async function transcribeWithGroq(
  audio: AudioPayload,
  signal: AbortSignal | undefined,
  language: Lang | undefined,
): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  const form = new FormData();
  form.append("file", toBlob(audio), fileName(audio.mime));
  form.append("model", process.env.GROQ_STT_MODEL ?? "whisper-large-v3-turbo");
  form.append("response_format", "json");
  const whisperLanguage = language ? WHISPER_LANG[language] : process.env.GROQ_STT_LANGUAGE;
  if (whisperLanguage) form.append("language", whisperLanguage);

  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: await withTimeout(signal, 8_000),
    });
    if (!response.ok) {
      logSttFailure(
        "groq",
        `HTTP ${response.status} (${audio.mime}): ${(await response.text()).slice(0, 240)}`,
      );
      return null;
    }
    const payload = (await response.json()) as { text?: string };
    const text = (payload.text ?? "").trim();
    if (!text) console.error(`[stt] groq returned an empty transcript (${audio.mime})`);
    return text || null;
  } catch (error) {
    logSttFailure("groq", error instanceof Error ? error.message : String(error));
    return null;
  }
}

export async function transcribe(
  audio: AudioPayload,
  customers: Customer[],
  signal?: AbortSignal,
  language?: Lang,
): Promise<SttResult> {
  const sarvam = await transcribeWithSarvam(audio, customers, signal, language);
  if (sarvam) return { text: sarvam, provider: "sarvam" };

  const groq = await transcribeWithGroq(audio, signal, language);
  if (groq) return { text: groq, provider: "groq" };

  return null;
}

export function hasSttProvider() {
  return Boolean(process.env.SARVAM_API_KEY || process.env.GROQ_API_KEY);
}
