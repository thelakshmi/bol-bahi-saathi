import type { Customer } from "@/lib/types";

/**
 * Step A — Speech to text.
 *
 * Sarvam `saaras:v4` first (built for Indian code-mixing and street noise),
 * Groq `whisper-large-v3-turbo` as the fallback. Returns `null` when neither
 * provider has a key so the client can fall back to browser recognition.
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

async function transcribeWithSarvam(
  audio: AudioPayload,
  customers: Customer[],
  signal?: AbortSignal,
): Promise<string | null> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return null;

  const form = new FormData();
  form.append("file", toBlob(audio), fileName(audio.mime));
  form.append("model", process.env.SARVAM_STT_MODEL ?? "saaras:v4");
  // codemix keeps Indic words in Devanagari; `translit` is the Latin-only mode.
  form.append("mode", process.env.SARVAM_STT_MODE ?? "codemix");
  if (process.env.SARVAM_STT_LANGUAGE) {
    form.append("language_code", process.env.SARVAM_STT_LANGUAGE);
  }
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
      signal: await withTimeout(signal, 20_000),
    });
    if (!response.ok) {
      logSttFailure(
        "sarvam",
        `HTTP ${response.status} (${audio.mime}): ${(await response.text()).slice(0, 240)}`,
      );
      return null;
    }
    const payload = (await response.json()) as { transcript?: string };
    const text = (payload.transcript ?? "").trim();
    if (!text) console.error(`[stt] sarvam returned an empty transcript (${audio.mime})`);
    return text || null;
  } catch (error) {
    logSttFailure("sarvam", error instanceof Error ? error.message : String(error));
    return null;
  }
}

async function transcribeWithGroq(
  audio: AudioPayload,
  signal?: AbortSignal,
): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  const form = new FormData();
  form.append("file", toBlob(audio), fileName(audio.mime));
  form.append("model", process.env.GROQ_STT_MODEL ?? "whisper-large-v3-turbo");
  form.append("response_format", "json");
  if (process.env.GROQ_STT_LANGUAGE) form.append("language", process.env.GROQ_STT_LANGUAGE);

  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: await withTimeout(signal, 20_000),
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
): Promise<SttResult> {
  const sarvam = await transcribeWithSarvam(audio, customers, signal);
  if (sarvam) return { text: sarvam, provider: "sarvam" };

  const groq = await transcribeWithGroq(audio, signal);
  if (groq) return { text: groq, provider: "groq" };

  return null;
}

export function hasSttProvider() {
  return Boolean(process.env.SARVAM_API_KEY || process.env.GROQ_API_KEY);
}
