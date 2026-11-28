"use client";

import { ChevronRight, Lock, LockOpen, Store } from "lucide-react";

import { useEffect, useState } from "react";

type Props = {
  voiceLock: boolean;
  onToggleVoiceLock: () => void;
};

/** Store identity + the two status pills the spec asks for. */
export default function StoreHeader({ voiceLock, onToggleVoiceLock }: Props) {
  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
    );
  }, []);

  return (
    <header className="store-header px-4 pt-4 pb-3">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-[15px] font-bold text-[#F6F3EC] shadow-[0_8px_18px_-10px_rgb(18_48_36_/_0.9)]">
          <Store size={18} strokeWidth={2.1} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold leading-tight text-ink">Raju Kirana Store</p>
          <p className="truncate text-[11.5px] leading-tight text-muted">
            Shivaji Nagar, Pune · {today || "\u00A0"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-bold text-brand">
          <i className="status-dot" aria-hidden />
          Store Open
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleVoiceLock}
          aria-pressed={voiceLock}
          title="Voice Lock keeps the mic ready. Turn it off to mute the mic."
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
            voiceLock
              ? "border-brand/25 bg-brand-soft text-brand"
              : "border-accent/40 bg-accent-soft text-[#92400E]"
          }`}
        >
          {voiceLock ? (
            <Lock size={13} strokeWidth={2.4} />
          ) : (
            <LockOpen size={13} strokeWidth={2.4} />
          )}
          Voice Lock: {voiceLock ? "Active" : "Off"}
        </button>

        <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-muted">
          {voiceLock ? "Mic ready" : "Mic muted"}
          <ChevronRight size={13} />
        </span>
      </div>
    </header>
  );
}
