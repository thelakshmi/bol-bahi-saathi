"use client";

import { ArrowUp, Mic, Square, Volume2, VolumeX } from "lucide-react";
import { useRef } from "react";

import { useLang } from "@/components/LanguageProvider";

type Props = {
  listening: boolean;
  processing: boolean;
  voiceLock: boolean;
  soundOn: boolean;
  draft: string;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onDraftChange: (value: string) => void;
  onSendDraft: () => void;
  onMicToggle: () => void;
  onToggleSound: () => void;
  caption: string;
};

/** Sticky bottom bar: type-in box, live waveform, giant push-to-talk mic. */
export default function ActionBar({
  listening,
  processing,
  voiceLock,
  soundOn,
  draft,
  canvasRef,
  onDraftChange,
  onSendDraft,
  onMicToggle,
  onToggleSound,
  caption,
}: Props) {
  const { t } = useLang();
  const inputRef = useRef<HTMLInputElement>(null);
  const canSend = draft.trim().length > 0 && !processing;

  return (
    <div className="action-bar">
      <div className="action-surface px-3.5 pt-3 pb-3.5">
        {/* Type instead of speak — same pipeline, same parser. */}
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend) onSendDraft();
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder={t("bar.draftPh")}
            aria-label={t("bar.draftAria")}
            disabled={processing}
            className="min-w-0 flex-1 rounded-full border border-line bg-surface-alt px-4 py-2.5 text-[14.5px] text-ink placeholder:text-muted/80 focus:border-brand/40 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label={t("bar.sendAria")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-[#F6F3EC] transition disabled:opacity-35"
          >
            <ArrowUp size={17} strokeWidth={2.6} />
          </button>
        </form>

        <canvas
          ref={canvasRef}
          className={`waveform-canvas${listening ? "" : " is-idle"}`}
          width={640}
          height={44}
          aria-hidden
          aria-label={listening ? "Live microphone waveform" : "Microphone idle"}
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundOn}
            title={soundOn ? t("bar.soundOnTitle") : t("bar.soundOffTitle")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft transition"
          >
            {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>

          <button
            type="button"
            onClick={onMicToggle}
            disabled={processing || !voiceLock}
            aria-label={
              listening
                ? t("bar.micRecordingAria")
                : voiceLock
                  ? t("bar.micStartAria")
                  : t("bar.micMutedAria")
            }
            aria-pressed={listening}
            data-listening={listening}
            className="mic-halo mic-button"
          >
            {processing ? (
              <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
                aria-hidden
              />
            ) : listening ? (
              <Square size={26} fill="currentColor" strokeWidth={0} aria-hidden />
            ) : (
              <Mic size={28} strokeWidth={2.1} aria-hidden />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              inputRef.current?.focus();
            }}
            aria-label={t("bar.focusBoxAria")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft transition"
          >
            <ArrowUp size={17} strokeWidth={2.4} className="rotate-90" />
          </button>
        </div>

        <p
          className={`mt-2 text-center text-[11.5px] font-semibold ${
            listening ? "text-danger" : "text-muted"
          }`}
          aria-live="polite"
        >
          {caption}
        </p>
      </div>
    </div>
  );
}
