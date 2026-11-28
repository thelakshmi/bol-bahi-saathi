"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * "Simulate Market Noise" — a procedural Indian bazaar / traffic bed built with
 * the Web Audio API (no audio file to ship, and it runs before any key exists).
 *
 * Low-passed brown noise = crowd + traffic; random two-tone honks = the bike
 * outside the shop. Gain stays low so the mic still picks up the speaker.
 */

const MASTER_GAIN = 0.16;

export function useMarketNoise() {
  const [active, setActive] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<{ stop: () => void } | null>(null);

  const stop = useCallback(() => {
    nodesRef.current?.stop();
    nodesRef.current = null;
    void contextRef.current?.close().catch(() => undefined);
    contextRef.current = null;
    setActive(false);
  }, []);

  const start = useCallback(() => {
    if (contextRef.current) return;
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return;

    const context = new AudioCtx();
    contextRef.current = context;

    const master = context.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(context.destination);

    /* ---- crowd + traffic bed: 4s of looping brown noise, gently filtered ---- */
    const length = context.sampleRate * 4;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const channel = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      channel[index] = last * 3.2;
    }

    const bed = context.createBufferSource();
    bed.buffer = buffer;
    bed.loop = true;
    const bedFilter = context.createBiquadFilter();
    bedFilter.type = "lowpass";
    bedFilter.frequency.value = 900;
    const bedGain = context.createGain();
    bedGain.gain.value = 0.75;
    bed.connect(bedFilter).connect(bedGain).connect(master);
    bed.start();

    /* ---- occasional honks and haggling blips ------------------------------ */
    const timers: number[] = [];
    const honk = () => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = Math.random() > 0.5 ? "sawtooth" : "square";
      oscillator.frequency.value = 320 + Math.random() * 260;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.5, context.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
      oscillator.connect(gain).connect(master);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.4);
    };
    const schedule = () => {
      const timer = window.setTimeout(
        () => {
          honk();
          schedule();
        },
        1400 + Math.random() * 3200,
      );
      timers.push(timer);
    };
    schedule();

    nodesRef.current = {
      stop: () => {
        timers.forEach((timer) => window.clearTimeout(timer));
        try {
          bed.stop();
        } catch {
          // already stopped
        }
      },
    };
    setActive(true);
  }, []);

  const toggle = useCallback(() => {
    if (active) stop();
    else start();
  }, [active, start, stop]);

  useEffect(() => () => stop(), [stop]);

  return { active, toggle, stop };
}
