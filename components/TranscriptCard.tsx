"use client";

import { CheckCircle2, Timer, Volume2, X } from "lucide-react";

import { formatRupees } from "@/lib/format";
import type { VoiceResponse } from "@/lib/types";

type Turn = VoiceResponse & { latency: number };

type Props = {
  turn: Turn;
  onReplay: () => void;
  onDismiss: () => void;
};

function badgeTone(intent: Turn["intent"]) {
  if (intent.status === "NEEDS_CLARIFICATION") return "badge-accent";
  if (intent.status === "RETRY") return "badge-danger";
  if (intent.action === "QUERY_SUMMARY") return "badge-brand";
  return "badge-brand";
}

function actionLabel(turn: Turn) {
  const { intent } = turn;
  if (intent.status === "NEEDS_CLARIFICATION") {
    return intent.candidates && intent.candidates.length > 1
      ? `${intent.candidates.length} matches`
      : intent.amount
        ? "Which customer?"
        : "Amount?";
  }
  switch (intent.action) {
    case "ADD_UDHAAR":
      return intent.correctedFrom
        ? `Self-Corrected → ${formatRupees(intent.amount ?? 0)}`
        : `Udhaar +${formatRupees(intent.amount ?? 0)}`;
    case "RECEIVE_PAYMENT":
      return intent.correctedFrom
        ? `Self-Corrected → ${formatRupees(intent.amount ?? 0)}`
        : `Jama −${formatRupees(intent.amount ?? 0)}`;
    case "CORRECT_ENTRY":
      return `Corrected ${formatRupees(intent.correctedFrom ?? 0)} → ${formatRupees(intent.amount ?? 0)}`;
    case "QUERY_SUMMARY":
      return "Summary";
    case "NEEDS_CLARIFICATION":
      return intent.candidates && intent.candidates.length > 1
        ? `${intent.candidates.length} matches`
        : "Needs Clarification";
    default:
      return turn.transcript ? "Low Confidence" : "Didn't hear";
  }
}

/** Short, visible reason — hover titles are useless on a phone. */
function sttLabel(error?: string) {
  if (!error) return "STT fail";
  if (error.toLowerCase().includes("silent")) return "Mic khamosh";
  if (error.includes("No STT key")) return "Key nahi mili";
  if (error.includes("No audio")) return "Audio nahi aayi";
  if (error.includes("failed")) return "STT fail";
  return "Error";
}

/** The judge-facing card: what we heard, what the brain parsed, how long it took. */
export default function TranscriptCard({ turn, onReplay, onDismiss }: Props) {
  const seconds = (turn.latency / 1000).toFixed(1);
  const cleared = turn.ok && turn.intent.status === "OK";

  return (
    <section className="transcript-card px-3.5 py-3" aria-live="polite">
      <header className="flex items-center gap-2">
        <span className={`badge-pill ${badgeTone(turn.intent)}`}>
          {cleared ? <CheckCircle2 size={11} /> : null}
          {actionLabel(turn)}
        </span>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss transcript"
          className="ml-auto grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-surface-alt"
        >
          <X size={13} />
        </button>
      </header>

      <p className="mt-2 line-clamp-2 text-[13.5px] italic leading-snug text-ink-soft">
        {turn.transcript ? `“${turn.transcript}”` : "Kuch sunai nahi diya."}
      </p>

      <p className="mt-1.5 text-[13px] leading-snug text-ink">{turn.reply}</p>

      <footer className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="badge-pill bg-surface-alt text-ink-soft">
          <Timer size={11} />
          {seconds}s
        </span>
        <span className="badge-pill bg-surface-alt text-ink-soft">
          {turn.intentProvider === "groq" ? "qwen3.8-27b" : "local rules"}
        </span>
        {turn.sttError && (
          <span
            className={`badge-pill ${turn.sttNeedsClientRetry ? "badge-danger" : "badge-accent"}`}
          >
            {sttLabel(turn.sttError)}
          </span>
        )}
        <button
          type="button"
          onClick={onReplay}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11.5px] font-semibold text-brand"
        >
          {turn.sttNeedsClientRetry ? (
            <Volume2 size={11} className="opacity-60" />
          ) : (
            <Volume2 size={11} />
          )}
          Sunao
        </button>
      </footer>
    </section>
  );
}
