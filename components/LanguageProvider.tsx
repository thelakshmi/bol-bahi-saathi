"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { DEFAULT_LANG, isLang, t, type Lang, type StringKey } from "@/lib/i18n";

/**
 * Shop language for the whole client tree: English, Hindi (Hinglish included)
 * or Kannada (Kanglish included). Chosen at sign-up (P2) and switchable from
 * the header; persisted per browser so a reload keeps the choice.
 */

const STORAGE_KEY = "dukaan-saathi-lang-v1";

type BoundTranslate = (key: StringKey, vars?: Record<string, string | number>) => string;

type LanguageValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Translate into the current language. */
  t: BoundTranslate;
};

const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  // Hydrate after mount — the server can only render the default.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isLang(saved)) setLangState(saved);
    } catch {
      // Private mode: the default language still works.
    }
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the choice lives for this session only.
    }
  }, []);

  const value = useMemo<LanguageValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => t(lang, key, vars),
    }),
    [lang, setLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLang(): LanguageValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLang must be used inside <LanguageProvider>");
  return ctx;
}
