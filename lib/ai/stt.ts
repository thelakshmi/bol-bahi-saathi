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
  const ext = mime.includes("wav") ? "wav" : mime.includes("mp3") ? "mp3" : "webm";
  return `utterance.${ext}`;
}

async function withTimeout(signal: AbortSignal | undefined, ms: number) {
  return AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])]);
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
  const keyterms = [
    ...customers.map((customer) => customer.name),
    ...customers.map((customer) => customer.locality),
  ].slice(0, 50);
  if (keyterms.length) form.append("keyterms", JSON.stringify(keyterms));

  try {
    const response = await fetch(SARVAM_URL, {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
      signal: await withTimeout(signal, 20_000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { transcript?: string };
    const text = (payload.transcript ?? "").trim();
    return text || null;
  } catch {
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
    if (!response.ok) return null;
    const payload = (await response.json()) as { text?: string };
    const text = (payload.text ?? "").trim();
    return text || null;
  } catch {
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
