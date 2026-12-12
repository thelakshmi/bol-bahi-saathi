import { NextResponse } from "next/server";

import { parseIntent } from "@/lib/ai/intent";
import { hasSttProvider, transcribe } from "@/lib/ai/stt";
import { synthesize } from "@/lib/ai/tts";
import { isLang, type Lang } from "@/lib/i18n";
import {
  applyTransaction,
  balanceForCustomer,
  makeTransaction,
  replaceTransaction,
  sortNewestFirst,
} from "@/lib/ledger";
import {
  describeReply,
  finalizeIntent,
  RETRY_MESSAGE,
  type ParseContext,
  type RecentTransaction,
} from "@/lib/parser";
import { retryReply, silentRecordingReply, writeFailedReply } from "@/lib/replies";
import { createSeedLedger } from "@/lib/seed";
import { correctEntry, loadLedger, storageProvider, writeEntry } from "@/lib/storage";
import { SILENT_WAV_PEAK, wavPeak } from "@/lib/wav";
import type { Ledger, SttProvider, Transaction, VoiceResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// STT + intent + TTS in one request; Vercel needs an explicit ceiling.
export const maxDuration = 30;

type VoiceRequest = {
  audio?: { data: string; mime: string };
  text?: string;
  /** Current browser ledger — only used when Supabase is not configured. */
  ledger?: Ledger;
  /** Shop language — STT, TTS and the spoken reply follow it. */
  language?: Lang;
  /** An unanswered clarifying question, carried over to the next utterance. */
  pending?: {
    amount: number;
    action: "ADD_UDHAAR" | "RECEIVE_PAYMENT";
    correctedFrom?: number | null;
    /** Set when the question was "which customer?" instead of "how much?". */
    customerId?: string | null;
  };
};

function latestTransaction(ledger: Ledger): RecentTransaction | null {
  const [latest] = sortNewestFirst(ledger.transactions);
  return latest ?? null;
}

function baseResponse(overrides: Partial<VoiceResponse>): VoiceResponse {
  return {
    ok: false,
    transcript: "",
    sttProvider: "none",
    intent: { action: "RETRY", status: "RETRY", badge: "Low Confidence" },
    intentProvider: "local",
    reply: RETRY_MESSAGE,
    storage: storageProvider(),
    timings: { stt: 0, intent: 0, tts: 0, total: 0 },
    ...overrides,
  };
}

/**
 * Peak of a measurable 16-bit WAV that is effectively silent, otherwise null.
 * Catches a dead microphone before we pay for — and wait on — an STT call,
 * and answers with the truth instead of "amount phir se boliye".
 */
function silentWavPeak(audio: { data: string; mime: string }): number | null {
  if (!audio.mime.toLowerCase().includes("wav")) return null;
  let peak: number | null = null;
  try {
    peak = wavPeak(Buffer.from(audio.data, "base64"));
  } catch {
    return null;
  }
  return peak !== null && peak < SILENT_WAV_PEAK ? peak : null;
}

/**
 * Step A → B → C.
 *
 * 1. Sarvam `saaras` (Groq Whisper fallback) turns the recording into text.
 * 2. Groq `qwen/qwen3.8-27b` (deterministic fallback) returns a strict JSON
 *    intent: add udhaar, receive payment, self-correct, clarify or summarise.
 * 3. The ledger is written atomically (Supabase) or returned for local state,
 *    and the Hinglish reply is spoken with Sarvam Bulbul when available.
 */
export async function POST(request: Request) {
  const started = Date.now();
  const body = (await request.json().catch(() => ({}))) as VoiceRequest;
  const storage = storageProvider();
  // Absent or bogus → undefined, so static env overrides still apply.
  const language = isLang(body.language) ? body.language : undefined;

  let sttMs = 0;
  let intentMs = 0;
  let ttsMs = 0;
  let sttProvider: SttProvider = "none";

  /* ---------------------------------------------------------------------- */
  /* Load the ledger                                                         */
  /* ---------------------------------------------------------------------- */
  let ledger: Ledger;
  if (storage === "supabase") {
    try {
      ledger = await loadLedger();
    } catch (error) {
      console.error("loadLedger", error);
      ledger = body.ledger ?? createSeedLedger();
    }
  } else {
    ledger = body.ledger ?? createSeedLedger();
  }

  const recent = latestTransaction(ledger);

  /* ---------------------------------------------------------------------- */
  /* Step A — speech to text                                                 */
  /* ---------------------------------------------------------------------- */
  let transcript = body.text?.trim() ?? "";
  let sttNeedsClientRetry = false;
  let sttError: string | undefined;

  if (!transcript) {
    if (!body.audio?.data) {
      sttNeedsClientRetry = true;
      sttError = "No audio or text was sent.";
    } else {
      const silentPeak = silentWavPeak(body.audio);
      if (silentPeak !== null) {
        console.error(
          `[stt] silent recording (peak=${silentPeak.toFixed(5)}) — mic captured nothing`,
        );
        return NextResponse.json(
          baseResponse({
            sttError: "Recording was silent.",
            reply: silentRecordingReply(language),
            sttNeedsClientRetry: false,
            timings: { stt: 0, intent: 0, tts: 0, total: Date.now() - started },
          }),
        );
      }
      const sttStarted = Date.now();
      const result = await transcribe(body.audio, ledger.customers, undefined, language);
      sttMs = Date.now() - sttStarted;
      if (result) {
        transcript = result.text;
        sttProvider = result.provider;
      } else {
        sttNeedsClientRetry = true;
        sttError = hasSttProvider() ? "Speech-to-text providers failed." : "No STT key configured.";
      }
    }
  }

  if (!transcript) {
    return NextResponse.json(
      baseResponse({
        sttProvider,
        sttNeedsClientRetry,
        sttError,
        reply: retryReply(language),
        timings: { stt: sttMs, intent: 0, tts: 0, total: Date.now() - started },
      }),
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Step B — intent, disambiguation, self-correction                        */
  /* ---------------------------------------------------------------------- */
  const ctx: ParseContext = { ledger, recentTransaction: recent, lang: language };
  const intentStarted = Date.now();
  const { intent: parsed, provider } = await parseIntent(transcript, ctx);
  intentMs = Date.now() - intentStarted;

  // A clarifying question from the previous turn is finished by this utterance:
  // "Shivaji Nagar waale Ramesh" answers *who*, "450" answers *how much*.
  const pending = body.pending;
  const pendingAmount = pending?.amount && pending.amount > 0 ? Math.round(pending.amount) : 0;
  const pendingAction =
    pending?.action === "RECEIVE_PAYMENT"
      ? "RECEIVE_PAYMENT"
      : pending?.action === "ADD_UDHAAR"
        ? "ADD_UDHAAR"
        : null;
  const pendingCustomer =
    pending?.customerId && ledger.customers.some((customer) => customer.id === pending.customerId)
      ? pending.customerId
      : null;

  const parsedAmount = parsed.amount && parsed.amount > 0 ? Math.round(parsed.amount) : null;
  const parsedCustomer = parsed.customerId ?? null;
  const onItsOwn =
    parsed.action === "QUERY_SUMMARY" ||
    parsed.action === "RETRY" ||
    parsed.action === "CORRECT_ENTRY";
  const alreadyComplete = Boolean(parsedAmount && parsedCustomer);

  let intent = parsed;
  if (
    pendingAction &&
    !onItsOwn &&
    !alreadyComplete &&
    (parsedAmount ?? pendingAmount) > 0 &&
    (parsedCustomer ?? pendingCustomer)
  ) {
    intent = finalizeIntent(
      {
        action: pendingAction,
        status: "OK",
        customerId: parsedCustomer ?? pendingCustomer,
        amount: parsedAmount ?? pendingAmount,
        correctedFrom: parsed.correctedFrom ?? pending?.correctedFrom ?? null,
      },
      ctx,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Step C — write the ledger                                               */
  /* ---------------------------------------------------------------------- */
  let transaction: Transaction | null = null;
  let balance: number | null = null;

  const amount = intent.amount ?? 0;
  const customerId = intent.customerId ?? null;

  try {
    if (intent.status === "OK" && amount > 0 && customerId) {
      if (intent.action === "ADD_UDHAAR" || intent.action === "RECEIVE_PAYMENT") {
        const entry = makeTransaction({
          customerId,
          amount,
          type: intent.action === "ADD_UDHAAR" ? "credit" : "payment",
        });
        if (storage === "supabase") {
          const result = await writeEntry(entry);
          balance = result.balance;
        } else {
          balance = balanceForCustomer([...ledger.transactions, entry], customerId);
        }
        ledger = applyTransaction(ledger, entry);
        transaction = entry;
      } else if (intent.action === "CORRECT_ENTRY" && recent) {
        if (storage === "supabase") {
          const result = await correctEntry(recent.id, amount);
          balance = result.balance;
        } else {
          balance = balanceForCustomer(
            ledger.transactions.map((item) => (item.id === recent.id ? { ...item, amount } : item)),
            recent.customerId,
          );
        }
        ledger = replaceTransaction(ledger, recent.id, amount);
        const updated = ledger.transactions.find((item) => item.id === recent.id) ?? null;
        transaction = updated;
      }
    }
  } catch (error) {
    console.error("ledger write", error);
    return NextResponse.json(
      baseResponse({
        transcript,
        intent,
        intentProvider: provider,
        reply: writeFailedReply(language),
        sttError: error instanceof Error ? error.message : "write failed",
        timings: {
          stt: sttMs,
          intent: intentMs,
          tts: 0,
          total: Date.now() - started,
        },
      }),
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Spoken reply                                                            */
  /* ---------------------------------------------------------------------- */
  const reply = describeReply(intent, { ledger, recentTransaction: recent, lang: language });

  const ttsStarted = Date.now();
  const audio = await synthesize(reply, undefined, language);
  ttsMs = Date.now() - ttsStarted;

  if (balance === null && intent.customerId) {
    balance = balanceForCustomer(ledger.transactions, intent.customerId);
  }

  const response: VoiceResponse = {
    ok: true,
    transcript,
    sttProvider,
    sttNeedsClientRetry,
    sttError,
    intent,
    intentProvider: provider,
    reply,
    transaction,
    balance,
    storage,
    ledger: storage === "local" ? ledger : undefined,
    audio,
    timings: { stt: sttMs, intent: intentMs, tts: ttsMs, total: Date.now() - started },
  };

  return NextResponse.json(response);
}
