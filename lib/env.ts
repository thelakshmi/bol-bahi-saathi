import type { Capabilities } from "@/lib/types";

/** Everything the client needs to know about which providers are live. */
export function capabilities(): Capabilities {
  const hasSarvam = Boolean(process.env.SARVAM_API_KEY);
  const hasGroq = Boolean(process.env.GROQ_API_KEY);
  const hasSupabase = Boolean(process.env.SUPABASE_URL && supabaseKey());

  const stt: Capabilities["stt"] = [];
  if (hasSarvam) stt.push("sarvam");
  if (hasGroq) stt.push("groq");

  return {
    storage: hasSupabase ? "supabase" : "local",
    auth: hasSupabase ? "supabase" : "local",
    stt,
    intent: hasGroq ? "groq" : "local",
    tts: hasSarvam ? "sarvam" : "browser",
    model: {
      stt: hasSarvam
        ? `${process.env.SARVAM_STT_MODEL ?? "saaras:v4"} · ${process.env.SARVAM_STT_MODE ?? "codemix"}`
        : hasGroq
          ? "whisper-large-v3-turbo"
          : "Browser SpeechRecognition",
      intent: hasGroq
        ? (process.env.GROQ_INTENT_MODEL ?? "qwen/qwen3.8-27b")
        : "Local rules parser",
      tts: hasSarvam ? (process.env.SARVAM_TTS_MODEL ?? "bulbul:v3") : "window.speechSynthesis",
    },
  };
}

/** Service role key if present, otherwise the public anon key. */
export function supabaseKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? "";
}
