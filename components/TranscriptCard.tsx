"use client";

import { CheckCircle2, Timer, Volume2, X } from "lucide-react";

import { useLang } from "@/components/LanguageProvider";
import { formatRupees } from "@/lib/format";
import type { VoiceResponse } from "@/lib/types";

type Turn = VoiceResponse & { latency: number };

type Props = {
  turn: Turn;
  onReplay: () => void;
  onDismiss: () => void;
};

type Translate = ReturnType<typeof useLang>["t"];

function badgeTone(intent: Turn["intent"]) {
  if (intent.status === "NEEDS_CLARIFICATION") return "badge-accent";
  if (intent.status === "RETRY") return "badge-danger";
  if (intent.action === "QUERY_SUMMARY") return "badge-brand";
  return "badge-brand";
}

function actionLabel(turn: Turn, t: Translate) {
  const { intent } = turn;
  if (intent.status === "NEEDS_CLARIFICATION") {
    return intent.candidates && intent.candidates.length > 1
      ? t("tr.matches", { n: intent.candidates.length })
      : intent.amount
        ? t("tr.whichCustomer")
        : t("tr.amountQ");
  }
  switch (intent.action) {
    case "ADD_UDHAAR":
      return intent.correctedFrom
        ? t("tr.corrected", { amount: formatRupees(intent.amount ?? 0) })
        : t("tr.udhaar", { amount: formatRupees(intent.amount ?? 0) });
    case "RECEIVE_PAYMENT":
      return intent.correctedFrom
        ? t("tr.corrected", { amount: formatRupees(intent.amount ?? 0) })
        : t("tr.jama", { amount: formatRupees(intent.amount ?? 0) });
    case "CORRECT_ENTRY":
      return t("tr.correctedTo", {
        from: formatRupees(intent.correctedFrom ?? 0),
        to: formatRupees(intent.amount ?? 0),
      });
    case "QUERY_SUMMARY":
      return t("tr.summary");
    case "NEEDS_CLARIFICATION":
      return intent.candidates && intent.candidates.length > 1
        ? t("tr.matches", { n: intent.candidates.length })
        : t("tr.needsClarification");
    default:
      return turn.transcript ? t("tr.lowConfidence") : t("tr.didntHear");
  }
}

/** Short, visible reason — hover titles are useless on a phone. */
function sttLabel(error: string | undefined, t: Translate) {
  if (!error) return t("stt.fail");
  if (error.toLowerCase().includes("silent")) return t("stt.silent");
  if (error.includes("No STT key")) return t("stt.noKey");
  if (error.includes("No audio")) return t("stt.noAudio");
  if (error.includes("failed")) return t("stt.fail");
  return t("stt.error");
}

/** The judge-facing card: what we heard, what the brain parsed, how long it took. */
export default function TranscriptCard({ turn, onReplay, onDismiss }: Props) {
  const { t } = useLang();
  const seconds = (turn.latency / 1000).toFixed(1);
  const cleared = turn.ok && turn.intent.status === "OK";

  return (
    <section className="transcript-card px-3.5 py-3" aria-live="polite">
      <header className="flex items-center gap-2">
        <span className={`badge-pill ${badgeTone(turn.intent)}`}>
          {cleared ? <CheckCircle2 size={11} /> : null}
          {actionLabel(turn, t)}
        </span>

        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("transcript.dismissAria")}
          className="ml-auto grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-surface-alt"
        >
          <X size={13} />
        </button>
      </header>

      <p className="mt-2 line-clamp-2 text-[13.5px] italic leading-snug text-ink-soft">
        {turn.transcript ? `“${turn.transcript}”` : t("transcript.noAudio")}
      </p>

      <p className="mt-1.5 text-[13px] leading-snug text-ink">{turn.reply}</p>

      <footer className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="badge-pill bg-surface-alt text-ink-soft">
          <Timer size={11} />
          {seconds}s
        </span>
        <span className="badge-pill bg-surface-alt text-ink-soft">
          {turn.intentProvider === "groq" ? "qwen3.8-27b" : t("transcript.modelLocal")}
        </span>
        {turn.sttError && (
          <span
            className={`badge-pill ${turn.sttNeedsClientRetry ? "badge-danger" : "badge-accent"}`}
          >
            {sttLabel(turn.sttError, t)}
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
          {t("transcript.replay")}
        </button>
      </footer>
    </section>
  );
}
