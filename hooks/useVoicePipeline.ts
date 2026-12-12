"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { BCP47, t, type Lang } from "@/lib/i18n";
import { convertToWav } from "@/lib/wav";
import type { Capabilities, Ledger, VoiceResponse } from "@/lib/types";

/**
 * The whole voice loop: capture → `/api/voice-transaction` → speak the reply.
 *
 * Capture never guesses:
 *  - boot fetch says the server has STT keys → MediaRecorder → WAV upload,
 *  - boot fetch says zero-key                → browser SpeechRecognition posts text,
 *  - boot fetch has not landed yet           → ask `/api/capabilities` ourselves
 *    (a slow fetch used to send the mic down the wrong path every time).
 *
 * When server STT comes back empty the browser recognizer gets one *visible*
 * second chance ("Ek baar aur boliye") instead of a silent one. Every failure
 * path ends in a user-visible message and `onStatus("idle")`, so a failed
 * attempt can never leave the mic stuck in "recording".
 *
 * The shop's language travels with every turn: it selects the browser
 * recognizer's `lang`, the request body's `language`, and the fallback
 * speech voice.
 */

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

/** Byte deviation from 128 below this means the mic captured silence. */
const SILENCE_PEAK = 6;

/** Errors that will never produce text — stop listening immediately. */
const FATAL_RECOGNITION_ERRORS = new Set(["not-allowed", "service-not-allowed", "audio-capture"]);

export type VoiceTurn = VoiceResponse & { latency: number };

export type PendingClarification = {
  amount: number;
  action: "ADD_UDHAAR" | "RECEIVE_PAYMENT";
  correctedFrom?: number | null;
  /** Held when the open question was "which customer?", not "how much?". */
  customerId?: string | null;
  candidates?: string[];
};

type Options = {
  capabilities: Capabilities | null;
  ledgerRef: React.RefObject<Ledger | null>;
  pendingRef: React.RefObject<PendingClarification | null>;
  soundOn: boolean;
  voiceLocked: boolean;
  /** Shop language — recognition, request and reply all follow it. */
  lang: Lang;
  onResult: (response: VoiceTurn) => void;
  onStatus: (status: "idle" | "recording" | "processing") => void;
  onNotice?: (message: string) => void;
};

type RecognitionOutcome = { text: string; error: string | null };

function pickMime() {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return undefined;
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

async function toBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function speechRecognitionSupported() {
  if (typeof window === "undefined") return false;
  return Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition);
}

/* Cached so a slow boot fetch can never send the mic down the wrong path. */
let capabilitiesRequest: Promise<Capabilities | null> | null = null;

function loadCapabilities(): Promise<Capabilities | null> {
  if (!capabilitiesRequest) {
    capabilitiesRequest = fetch("/api/capabilities")
      .then(async (response) => (response.ok ? ((await response.json()) as Capabilities) : null))
      .catch(() => null)
      .then((value) => {
        if (!value) capabilitiesRequest = null; // failed → the next tap retries
        return value;
      });
  }
  return capabilitiesRequest;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/** SpeechRecognition error codes → the sentence the shopkeeper actually reads. */
function recognitionErrorText(code: string | null | undefined, lang: Lang) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return t(lang, "hook.errPerm");
    case "audio-capture":
      return t(lang, "hook.errNoDevice");
    case "network":
      return t(lang, "hook.errNetwork");
    case "no-speech":
    case "timeout":
      return t(lang, "hook.errNoSpeech");
    case "unsupported":
      return t(lang, "hook.errUnsupported");
    default:
      return t(lang, "hook.errGeneric");
  }
}

export function useVoicePipeline(options: Options) {
  const {
    capabilities,
    ledgerRef,
    pendingRef,
    soundOn,
    voiceLocked,
    lang,
    onResult,
    onStatus,
    onNotice,
  } = options;

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const levelTimerRef = useRef<number | null>(null);
  const timeDomainRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const peakRef = useRef(0);
  const levelSampledRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionErrorRef = useRef<string | null>(null);
  const recognitionEndedRef = useRef(false);
  const browserTranscriptRef = useRef("");
  const busyRef = useRef(false);
  const soundRef = useRef(soundOn);
  /** Read inside long callbacks without re-creating them on every switch. */
  const langRef = useRef(lang);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  /* ---------------------------------------------------------------------- */
  /* Speech output                                                           */
  /* ---------------------------------------------------------------------- */

  const speak = useCallback((text: string, audio?: VoiceResponse["audio"]) => {
    if (!text) return;

    if (audio?.base64) {
      try {
        const clip = new Audio(`data:${audio.mime};base64,${audio.base64}`);
        clip.play().catch(() => speakWithBrowser(text, langRef.current));
        return;
      } catch {
        // fall through to the browser voice
      }
    }
    speakWithBrowser(text, langRef.current);
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Round trip                                                              */
  /* ---------------------------------------------------------------------- */

  const send = useCallback(
    async (payload: { audio?: { data: string; mime: string }; text?: string; label?: string }) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setProcessing(true);
      onStatus("processing");
      setError(null);

      const started = performance.now();
      try {
        const response = await fetch("/api/voice-transaction", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audio: payload.audio,
            text: payload.text,
            language: langRef.current,
            ledger: ledgerRef.current ?? undefined,
            pending: pendingRef.current ?? undefined,
          }),
        });
        if (!response.ok) throw new Error(`voice pipeline ${response.status}`);
        const result = (await response.json()) as VoiceResponse;

        // Server heard nothing (no key, provider down, empty transcript): give
        // the browser recognizer one *visible* second chance — say it out loud
        // so the shopkeeper knows to speak again instead of staring at a
        // spinner that silently times out.
        if (result.sttNeedsClientRetry && !payload.text) {
          onNotice?.(t(langRef.current, "hook.retryNotice"));
          onStatus("recording");
          const outcome = await recognizeOnce({
            timeoutMs: 10_000,
            lang: langRef.current,
            onPartial: (text) => setLiveTranscript(text),
          });
          onStatus("processing");
          if (outcome.text) {
            busyRef.current = false;
            setProcessing(false);
            await send({ ...payload, text: outcome.text, label: "browser" });
            return;
          }
          onNotice?.(recognitionErrorText(outcome.error, langRef.current));
        }

        setLiveTranscript(result.transcript);
        const latency = Math.round(performance.now() - started);
        onResult({ ...result, latency });
        if (soundRef.current && result.reply) speak(result.reply, result.audio);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? t(langRef.current, "hook.errTemplate", { message: caught.message })
            : t(langRef.current, "hook.errGenericPipeline"),
        );
        onNotice?.(t(langRef.current, "hook.pipelineFail"));
      } finally {
        busyRef.current = false;
        setProcessing(false);
        onStatus("idle");
      }
    },
    [ledgerRef, onNotice, onResult, onStatus, pendingRef, speak],
  );

  /* ---------------------------------------------------------------------- */
  /* Capture                                                                  */
  /* ---------------------------------------------------------------------- */

  const drawWave = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const bars = 34;
    const values = new Uint8Array(analyser.frequencyBinCount);

    const frame = () => {
      analyser.getByteFrequencyData(values);
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      const step = Math.floor(values.length / bars) || 1;
      const barWidth = width / bars - 2;

      for (let index = 0; index < bars; index += 1) {
        const value = values[index * step] ?? 32;
        const barHeight = Math.max(3, (value / 255) * height * 0.92);
        const x = index * (barWidth + 2);
        const y = (height - barHeight) / 2;
        const gradient = context.createLinearGradient(0, y, 0, y + barHeight);
        gradient.addColorStop(0, "#D97706");
        gradient.addColorStop(1, "#1B4332");
        context.fillStyle = gradient;
        context.beginPath();
        context.roundRect(x, y, barWidth, barHeight, 3);
        context.fill();
      }
      frameRef.current = requestAnimationFrame(frame);
    };

    cancelAnimationFrame(frameRef.current ?? 0);
    frameRef.current = requestAnimationFrame(frame);
  }, []);

  const teardown = useCallback(() => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    if (levelTimerRef.current !== null) {
      window.clearInterval(levelTimerRef.current);
      levelTimerRef.current = null;
    }
    timeDomainRef.current = null;
    analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setListening(false);
  }, []);

  /**
   * After `recognition.stop()` Chrome flushes the final result asynchronously —
   * reading the transcript immediately used to drop the tail of every sentence.
   */
  const settleRecognition = useCallback(
    (session: SpeechRecognitionLike): Promise<RecognitionOutcome> => {
      return new Promise((resolve) => {
        const done = () =>
          resolve({
            text: browserTranscriptRef.current.trim(),
            error: recognitionErrorRef.current,
          });

        if (recognitionEndedRef.current) {
          done();
          return;
        }

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          session.onend = null;
          session.onerror = null;
          done();
        };

        session.onend = finish;
        session.onerror = (event) => {
          recognitionErrorRef.current = event?.error ?? recognitionErrorRef.current;
          finish();
        };
        try {
          session.stop();
        } catch {
          finish();
        }
        window.setTimeout(finish, 1500);
      });
    },
    [],
  );

  const start = useCallback(async () => {
    if (voiceLocked) {
      onNotice?.(t(langRef.current, "hook.lockNotice"));
      return;
    }
    if (busyRef.current || listening) return;

    // Decide the capture path from facts, never from a fetch that has not
    // landed: unknown capabilities try the server first (it answers
    // `sttNeedsClientRetry` when it has no keys, and the retry is visible).
    const caps = capabilities ?? (await withTimeout(loadCapabilities(), 3000));
    const serverStt = caps ? caps.stt.length > 0 : true;

    if (!serverStt && !speechRecognitionSupported()) {
      setError(t(langRef.current, "hook.noRecognition"));
      onStatus("idle");
      return;
    }

    try {
      setError(null);
      setLiveTranscript("");
      peakRef.current = 0;
      levelSampledRef.current = false;
      recognitionErrorRef.current = null;
      recognitionEndedRef.current = false;

      // noiseSuppression stays off on purpose: the "market noise" test must reach the model.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: false, echoCancellation: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
      const context = new AudioCtx();
      audioContextRef.current = context;
      // A suspended context draws a flat waveform, which reads as "mic is dead".
      if (context.state === "suspended") await context.resume().catch(() => undefined);

      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Peak level on a timer, not only on rAF: requestAnimationFrame freezes in
      // a background tab, and the silence gate must never fire just because the
      // user switched apps mid-recording.
      timeDomainRef.current = new Uint8Array(analyser.fftSize);
      const sampleLevel = () => {
        const target = analyserRef.current;
        const buffer = timeDomainRef.current;
        if (!target || !buffer) return;
        target.getByteTimeDomainData(buffer);
        let peak = 0;
        for (let index = 0; index < buffer.length; index += 1) {
          const deviation = Math.abs((buffer[index] ?? 128) - 128);
          if (deviation > peak) peak = deviation;
        }
        if (peak > peakRef.current) peakRef.current = peak;
        levelSampledRef.current = true;
      };
      sampleLevel();
      levelTimerRef.current = window.setInterval(sampleLevel, 200);

      drawWave();

      if (serverStt) {
        const mime = pickMime();
        const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size) chunksRef.current.push(event.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (blob.size < 900) {
            setError(t(langRef.current, "hook.errShort"));
            teardown();
            onStatus("idle");
            return;
          }
          // A silent capture can never be transcribed — say so instead of
          // burning an API call and replying "amount phir se boliye".
          if (levelSampledRef.current && peakRef.current < SILENCE_PEAK) {
            setError(t(langRef.current, "hook.errSilent"));
            teardown();
            onStatus("idle");
            return;
          }
          void (async () => {
            try {
              // Sarvam only accepts wav/mp3, so hand it a WAV and keep the raw
              // webm as the Groq fallback if the browser cannot decode it.
              const wav = await convertToWav(blob);
              const audio = wav
                ? { data: await toBase64(wav), mime: "audio/wav" }
                : { data: await toBase64(blob), mime: blob.type || "audio/webm" };
              // Release the mic before the network round trip — and before any
              // browser-recognition retry, which needs the microphone itself.
              teardown();
              await send({ audio });
            } catch {
              teardown();
              setError(t(langRef.current, "hook.errSend"));
              onStatus("idle");
            }
          })();
        };
        recorder.start();
        recorderRef.current = recorder;
      } else {
        browserTranscriptRef.current = "";
        const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
        if (Recognition) {
          const session = new Recognition();
          session.lang = BCP47[langRef.current];
          session.interimResults = true;
          session.continuous = true;
          session.onresult = (event: SpeechRecognitionEventLike) => {
            const text = Array.from(event.results)
              .map((item) => item[0]?.transcript ?? "")
              .join(" ")
              .trim();
            if (text) {
              browserTranscriptRef.current = text;
              setLiveTranscript(text);
            }
          };
          session.onerror = (event) => {
            const code = event?.error ?? null;
            recognitionErrorRef.current = code;
            // A dead mic will never produce text — stop immediately instead of
            // leaving the UI on "Sun raha hoon…" with no way out.
            if (code && FATAL_RECOGNITION_ERRORS.has(code)) {
              recognitionRef.current = null;
              try {
                session.abort?.();
              } catch {
                // already gone
              }
              teardown();
              setError(recognitionErrorText(code, langRef.current));
              onStatus("idle");
            }
          };
          session.onend = () => {
            recognitionEndedRef.current = true;
          };
          recognitionRef.current = session;
          session.start();
        }
      }

      setListening(true);
      onStatus("recording");
    } catch (caught) {
      teardown();
      setError(
        caught instanceof Error && caught.name === "NotAllowedError"
          ? t(langRef.current, "hook.errPerm")
          : caught instanceof Error && caught.name === "NotFoundError"
            ? t(langRef.current, "hook.errNoDevice")
            : t(langRef.current, "hook.errStart"),
      );
      onStatus("idle");
    }
  }, [capabilities, drawWave, listening, onNotice, onStatus, send, teardown, voiceLocked]);

  const stop = useCallback(() => {
    if (!listening) return;
    setListening(false);

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      // teardown + onStatus("idle") run from recorder.onstop once the blob is ready
      recorderRef.current.stop();
      return;
    }

    const recognition = recognitionRef.current;
    if (recognition) {
      recognitionRef.current = null;
      setProcessing(true);
      onStatus("processing");
      void (async () => {
        const outcome = await settleRecognition(recognition);
        teardown();
        if (outcome.text) {
          await send({ text: outcome.text });
          return;
        }
        setProcessing(false);
        onStatus("idle");
        if (outcome.error) {
          setError(recognitionErrorText(outcome.error, langRef.current));
        } else if (levelSampledRef.current && peakRef.current < SILENCE_PEAK) {
          setError(t(langRef.current, "hook.errSilent"));
        } else {
          setError(recognitionErrorText(null, langRef.current));
        }
      })();
      return;
    }

    teardown();
    onStatus("idle");
  }, [listening, onStatus, send, settleRecognition, teardown]);

  /* ---------------------------------------------------------------------- */
  /* Direct text / sample chips                                              */
  /* ---------------------------------------------------------------------- */

  const sendText = useCallback(
    async (text: string) => {
      const value = text.trim();
      if (!value) return;
      setLiveTranscript(value);
      await send({ text: value });
    },
    [send],
  );

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      if (levelTimerRef.current !== null) window.clearInterval(levelTimerRef.current);
      recognitionRef.current?.abort?.();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return {
    listening,
    processing,
    liveTranscript,
    error,
    clearError,
    canvasRef,
    start,
    stop,
    send,
    sendText,
    speak,
    speechSupported: speechRecognitionSupported(),
  };
}

/** One-shot browser recognition for the visible "Ek baar aur boliye" retry. */
function recognizeOnce(
  options: { timeoutMs?: number; lang?: Lang; onPartial?: (text: string) => void } = {},
): Promise<RecognitionOutcome> {
  const { timeoutMs = 10_000, lang = "hi", onPartial } = options;
  return new Promise((resolve) => {
    const Recognition =
      typeof window === "undefined"
        ? undefined
        : (window.SpeechRecognition ?? window.webkitSpeechRecognition);
    if (!Recognition) {
      resolve({ text: "", error: "unsupported" });
      return;
    }
    const session = new Recognition();
    let transcript = "";
    let error: string | null = null;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        session.abort?.();
      } catch {
        // already stopped
      }
      resolve({ text: transcript.trim(), error });
    };
    session.lang = BCP47[lang];
    session.interimResults = true;
    session.continuous = false;
    session.onresult = (event: SpeechRecognitionEventLike) => {
      transcript = Array.from(event.results)
        .map((item) => item[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (transcript) onPartial?.(transcript);
      if (event.results[event.results.length - 1]?.isFinal) finish();
    };
    session.onerror = (event) => {
      error = event?.error ?? "error";
      finish();
    };
    session.onend = finish;
    try {
      session.start();
      window.setTimeout(finish, timeoutMs);
    } catch {
      finish();
    }
  });
}

function speakWithBrowser(text: string, lang: Lang) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    // Prefer the shop's language, then a close fallback (a device without a
    // Kannada voice still says the reply), then anything available.
    const exact = voices.find((voice) => voice.lang?.toLowerCase().startsWith(lang));
    const fallback = voices.find((voice) =>
      voice.lang?.toLowerCase().startsWith(lang === "kn" ? "hi" : "en"),
    );
    utterance.voice = exact ?? fallback ?? voices[0] ?? null;
    utterance.lang = BCP47[lang];
    utterance.rate = 1;
    synth.speak(utterance);
  } catch {
    // Speech output is a nicety; the ledger never depends on it.
  }
}

/* -------------------------------------------------------------------------- */
/* Minimal SpeechRecognition typings (the DOM lib keeps them vendor-prefixed)  */
/* -------------------------------------------------------------------------- */

type SpeechRecognitionEventLike = {
  results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string } }> & { length: number };
};

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    webkitAudioContext?: typeof AudioContext;
  }
}
