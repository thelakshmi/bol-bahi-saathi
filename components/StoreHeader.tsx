"use client";

import { Globe, Lock, LockOpen, LogOut, Store } from "lucide-react";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { useLang } from "@/components/LanguageProvider";
import { LANGS, LANG_LABELS, LOCALE, type Lang } from "@/lib/i18n";

type Props = {
  voiceLock: boolean;
  onToggleVoiceLock: () => void;
};

/** Store identity + the status pills + the language switcher. */
export default function StoreHeader({ voiceLock, onToggleVoiceLock }: Props) {
  const { lang, setLang, t } = useLang();
  const { signOut } = useAuth();
  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString(LOCALE[lang], {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
    );
  }, [lang]);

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
          {t("header.open")}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleVoiceLock}
          aria-pressed={voiceLock}
          title={t("header.lockHint")}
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
          {voiceLock ? t("header.lockOn") : t("header.lockOff")}
        </button>

        <label className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-soft">
          <Globe size={13} strokeWidth={2.4} aria-hidden />
          <span className="sr-only">{t("header.langAria")}</span>
          <select
            value={lang}
            onChange={(event) => setLang(event.target.value as Lang)}
            aria-label={t("header.langAria")}
            className="max-w-[92px] cursor-pointer appearance-none bg-transparent text-[11.5px] font-semibold text-ink-soft focus:outline-none"
          >
            {LANGS.map((code) => (
              <option key={code} value={code}>
                {LANG_LABELS[code]}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => void signOut()}
          aria-label={t("auth.signOutAria")}
          title={t("auth.signOutAria")}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft transition active:scale-95"
        >
          <LogOut size={14} strokeWidth={2.3} />
        </button>
      </div>
    </header>
  );
}
