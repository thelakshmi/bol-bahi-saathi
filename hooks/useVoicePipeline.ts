"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { convertToWav } from "@/lib/wav";
import type { Capabilities, Ledger, VoiceResponse } from "@/lib/types";

/**
 * The whole voice loop: capture → `/api/voice-transaction` → speak the reply.
 *
 * Two capture paths so the app always works:
 *  - server STT (Sarvam / Groq)  → records with `MediaRecorder` and posts audio,
 *  - no STT key at all          → falls back to the browser's SpeechRecognition
 *                                 and posts text instead.
 */

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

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
  onResult: (response: VoiceTurn) => void;
  onStatus: (status: "idle" | "recording" | "processing") => void;
  onNotice?: (message: string) => void;
};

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

export function useVoicePipeline(options: Options) {
  const {
    capabilities,
    ledgerRef,
    pendingRef,
    soundOn,
    voiceLocked,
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
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const browserTranscriptRef = useRef("");
  const busyRef = useRef(false);
  const soundRef = useRef(soundOn);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  /* ---------------------------------------------------------------------- */
  /* Speech output                                                           */
  /* ---------------------------------------------------------------------- */

  const speak = useCallback((text: string, audio?: VoiceResponse["audio"]) => {
    if (!text) return;

    if (audio?.base64) {
      try {
        const clip = new Audio(`data:${audio.mime};base64,${audio.base64}`);
        clip.play().catch(() => speakWithBrowser(text));
        return;
      } catch {
        // fall through to the browser voice
      }
    }
    speakWithBrowser(text);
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
            ledger: ledgerRef.current ?? undefined,
            pending: pendingRef.current ?? undefined,
          }),
        });
        if (!response.ok) throw new Error(`voice pipeline ${response.status}`);
        const result = (await response.json()) as VoiceResponse;

        // No STT key (or the provider failed): try the browser's recognizer once.
        if (result.sttNeedsClientRetry && !payload.text) {
          const fallback = await recognizeOnce();
          if (fallback) {
            busyRef.current = false;
            setProcessing(false);
            await send({ ...payload, text: fallback, label: "browser" });
            return;
          }
          onNotice?.(
            "Mic se kuch samajh nahi aaya — mic ki permission/device check karein, ya neeche likh kar bhejein.",
          );
        }

        setLiveTranscript(result.transcript);
        const latency = Math.round(performance.now() - started);
        onResult({ ...result, latency });
        if (soundRef.current && result.reply) speak(result.reply, result.audio);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? `Pipeline error: ${caught.message}`
            : "Voice pipeline failed. Try again.",
        );
        onNotice?.("Voice pipeline failed — check the dev server.");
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
    analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setListening(false);
  }, []);

  const start = useCallback(async () => {
    if (voiceLocked) {
      onNotice?.("Voice lock is on — tap the pill in the header to unlock the mic.");
      return;
    }
    if (busyRef.current || listening) return;

    const serverStt = Boolean(capabilities?.stt.length);
    if (!serverStt && !speechRecognitionSupported()) {
      setError("Is browser mein speech recognition nahi hai — neeche sample chip tap karein.");
      return;
    }

    try {
      setError(null);
      setLiveTranscript("");
      // noiseSuppression stays off on purpose: the "market noise" test must reach the model.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: false, echoCancellation: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
      const context = new AudioCtx();
      audioContextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      analyserRef.current = analyser;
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
            setError("Bohot chhota recording — thoda der tak dabaye rakhein.");
            teardown();
            return;
          }
          void (async () => {
            // Sarvam only accepts wav/mp3, so hand it a WAV and keep the raw
            // webm as the Groq fallback if the browser cannot decode it.
            const wav = await convertToWav(blob);
            const audio = wav
              ? { data: await toBase64(wav), mime: "audio/wav" }
              : { data: await toBase64(blob), mime: blob.type || "audio/webm" };
            await send({ audio });
          })().finally(teardown);
        };
        recorder.start();
        recorderRef.current = recorder;
      } else {
        browserTranscriptRef.current = "";
        const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
        if (Recognition) {
          const session = new Recognition();
          session.lang = "hi-IN";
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
          ? "Mic permission chahiye — browser mein microphone allow karein."
          : "Mic start nahi hua.",
      );
    }
  }, [capabilities, drawWave, listening, onNotice, onStatus, send, teardown, voiceLocked]);

  const stop = useCallback(() => {
    if (!listening) return;
    setListening(false);

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      // teardown runs from recorder.onstop once the blob is ready
      recorderRef.current.stop();
      return;
    }

    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.stop();
      recognition.onend = null;
      recognitionRef.current = null;
      const text = browserTranscriptRef.current.trim();
      teardown();
      if (text) {
        setProcessing(true);
        void send({ text }).finally(() => setProcessing(false));
      } else {
        setError("Awaaz nahi mili — dobara dabake boliye.");
      }
      return;
    }

    teardown();
  }, [listening, send, teardown]);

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

  useEffect(() => {
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      recognitionRef.current?.abort?.();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return {
    listening,
    processing,
    liveTranscript,
    error,
    canvasRef,
    start,
    stop,
    send,
    sendText,
    speak,
    speechSupported: speechRecognitionSupported(),
  };
}

/** One-shot browser recognition, used when no server STT key is configured. */
function recognizeOnce(timeoutMs = 8000) {
  return new Promise<string | null>((resolve) => {
    const Recognition =
      typeof window === "undefined"
        ? undefined
        : (window.SpeechRecognition ?? window.webkitSpeechRecognition);
    if (!Recognition) {
      resolve(null);
      return;
    }
    const session = new Recognition();
    let transcript = "";
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(transcript.trim() || null);
    };
    session.lang = "hi-IN";
    session.interimResults = true;
    session.continuous = false;
    session.onresult = (event: SpeechRecognitionEventLike) => {
      transcript = Array.from(event.results)
        .map((item) => item[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (event.results[event.results.length - 1]?.isFinal) finish();
    };
    session.onerror = finish;
    session.onend = finish;
    try {
      session.start();
      setTimeout(finish, timeoutMs);
    } catch {
      finish();
    }
  });
}

function speakWithBrowser(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const hindi = voices.find((voice) => voice.lang?.toLowerCase().startsWith("hi"));
    const english = voices.find((voice) => voice.lang?.toLowerCase().startsWith("en-in"));
    utterance.voice = hindi ?? english ?? voices[0] ?? null;
    utterance.lang = "hi-IN";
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
  onerror: (() => void) | null;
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
