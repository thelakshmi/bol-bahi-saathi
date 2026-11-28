"use client";

import { Mic, Square, TrafficCone, Volume2, VolumeX } from "lucide-react";

type Props = {
  listening: boolean;
  processing: boolean;
  voiceLock: boolean;
  soundOn: boolean;
  noiseActive: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onMicToggle: () => void;
  onToggleNoise: () => void;
  onToggleSound: () => void;
  caption: string;
};

/** Sticky bottom bar: waveform, giant push-to-talk mic, market noise toggle. */
export default function ActionBar({
  listening,
  processing,
  voiceLock,
  soundOn,
  noiseActive,
  canvasRef,
  onMicToggle,
  onToggleNoise,
  onToggleSound,
  caption,
}: Props) {
  const busy = processing;

  return (
    <div className="action-bar">
      <div className="action-surface px-3.5 pt-3 pb-3.5">
        <canvas
          ref={canvasRef}
          className="waveform-canvas"
          width={640}
          height={44}
          aria-hidden
          aria-label={listening ? "Live microphone waveform" : "Microphone idle"}
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            data-active={noiseActive}
            onClick={onToggleNoise}
            aria-pressed={noiseActive}
            className="noise-toggle flex max-w-[104px] flex-col items-center gap-1 rounded-2xl border border-line bg-surface px-2.5 py-2 text-center text-[10px] font-semibold leading-tight text-ink-soft transition"
          >
            <TrafficCone size={16} strokeWidth={2} className={noiseActive ? "text-accent" : ""} />
            Simulate Market Noise
          </button>

          <button
            type="button"
            data-listening={listening}
            className="mic-halo mic-button"
            onClick={onMicToggle}
            disabled={busy || !voiceLock}
            aria-label={
              busy
                ? "Processing"
                : listening
                  ? "Stop recording"
                  : voiceLock
                    ? "Tap to speak"
                    : "Voice lock is off"
            }
            style={!voiceLock ? { opacity: 0.45 } : undefined}
          >
            {busy ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : listening ? (
              <Square size={22} fill="currentColor" strokeWidth={1.5} />
            ) : (
              <Mic size={26} strokeWidth={1.9} />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Mute Saathi" : "Unmute Saathi"}
            className="flex max-w-[104px] flex-col items-center gap-1 rounded-2xl border border-line bg-surface px-2.5 py-2 text-center text-[10px] font-semibold leading-tight text-ink-soft"
          >
            {soundOn ? (
              <Volume2 size={16} strokeWidth={2} className="text-brand" />
            ) : (
              <VolumeX size={16} strokeWidth={2} />
            )}
            Saathi {soundOn ? "bol raha hai" : "chup hai"}
          </button>
        </div>

        <p className="mt-2 text-center text-[11.5px] font-semibold tracking-[0.06em] text-muted uppercase">
          {caption}
        </p>
      </div>
    </div>
  );
}
