"use client";

import { Store, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { useLang } from "@/components/LanguageProvider";
import { LANGS, LANG_LABELS, t as translate, type Lang, type StringKey } from "@/lib/i18n";

/**
 * The gate always speaks English — the shop picks its own language on the way
 * in (the dropdown on sign-up, the switcher in the header once inside), never
 * the other way round. Error and notice keys resolve through the same binder,
 * so even failures stay in English here.
 */
function t(key: StringKey, vars?: Record<string, string | number>): string {
  return translate("en", key, vars);
}

const FIELD =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand/25";

const SUBMIT =
  "w-full rounded-xl bg-brand px-4 py-3 text-[15px] font-bold text-[#F6F3EC] transition active:scale-[0.99] disabled:opacity-50";

/**
 * First screen of the app: email + password, with the language dropdown on
 * account creation. Local mode (no Supabase key) adds a one-tap demo shop so
 * the keyless `docker compose up` run still reaches the ledger.
 */
export default function LoginScreen() {
  const { lang, setLang } = useLang();
  const { mode, signIn, signUp, startDemo } = useAuth();

  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signupLang, setSignupLang] = useState<Lang>(lang);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<StringKey | null>(null);
  const [noticeKey, setNoticeKey] = useState<StringKey | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrorKey(null);
    setNoticeKey(null);
    setBusy(true);
    try {
      if (tab === "signin") {
        const error = await signIn(email, password);
        if (error) setErrorKey(error);
        // No error → the provider set the user and the gate swaps screens.
      } else {
        const outcome = await signUp(email, password, signupLang);
        if (outcome === "confirm") {
          setNoticeKey("auth.confirmSent");
          setTab("signin");
        } else if (outcome) {
          setErrorKey(outcome);
        } else {
          // The account's language becomes the shop's language.
          setLang(signupLang);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function demo() {
    if (busy) return;
    setErrorKey(null);
    setBusy(true);
    try {
      await startDemo();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-frame">
      <div className="flex min-h-dvh flex-col justify-center px-5 py-8">
        {/* Brand */}
        <div className="text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-brand text-[#F6F3EC] shadow-[0_10px_24px_-14px_rgb(18_48_36_/_0.9)]">
            <Store size={26} strokeWidth={2.1} aria-hidden />
          </div>
          <h1 className="mt-3.5 text-[22px] font-extrabold leading-tight text-ink">
            {t("auth.brand")}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">{t("auth.tagline")}</p>
        </div>

        {/* Card */}
        <div className="mt-6 rounded-[20px] border border-line bg-surface p-4 shadow-[0_18px_44px_-30px_rgb(18_48_36_/_0.5)]">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-surface-alt p-1">
            {(["signin", "signup"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setTab(value);
                  setErrorKey(null);
                  setNoticeKey(null);
                }}
                aria-pressed={tab === value}
                className={`rounded-full px-3 py-2 text-[13px] font-bold transition ${
                  tab === value ? "bg-brand text-[#F6F3EC]" : "text-ink-soft"
                }`}
              >
                {value === "signin" ? t("auth.signIn") : t("auth.signUp")}
              </button>
            ))}
          </div>

          {errorKey && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] leading-snug text-danger"
            >
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              <span>{t(errorKey)}</span>
            </div>
          )}
          {!errorKey && noticeKey && (
            <div className="mt-3 rounded-xl border border-brand/25 bg-brand-soft px-3 py-2.5 text-[13px] leading-snug text-brand">
              {t(noticeKey)}
            </div>
          )}

          {/* noValidate: our error banner speaks the shop's language, not the
              browser's locale-timed validation bubbles. */}
          <form onSubmit={submit} noValidate className="mt-3.5 space-y-2.5">
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-ink-soft">
                {t("auth.email")}
              </span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t("auth.emailPh")}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                className={FIELD}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-ink-soft">
                {t("auth.password")}
              </span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t("auth.passwordPh")}
                autoComplete={tab === "signin" ? "current-password" : "new-password"}
                className={FIELD}
              />
            </label>

            {tab === "signup" && (
              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold text-ink-soft">
                  {t("auth.langLabel")}
                </span>
                <select
                  value={signupLang}
                  onChange={(event) => setSignupLang(event.target.value as Lang)}
                  className={`${FIELD} cursor-pointer`}
                >
                  {LANGS.map((code) => (
                    <option key={code} value={code}>
                      {LANG_LABELS[code]}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button type="submit" disabled={busy} className={SUBMIT}>
              {busy ? "…" : tab === "signin" ? t("auth.submitSignIn") : t("auth.submitSignUp")}
            </button>
          </form>

          {/* One-tap demo — only when accounts live in this browser. */}
          {mode === "local" && (
            <>
              <div className="my-3.5 flex items-center gap-3">
                <span className="h-px flex-1 bg-line" />
                <span className="h-px flex-1 bg-line" />
              </div>
              <button
                type="button"
                onClick={() => void demo()}
                disabled={busy}
                className="w-full rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-[14px] font-bold text-brand transition active:scale-[0.99] disabled:opacity-50"
              >
                {t("auth.demo")}
              </button>
              <p className="mt-2 text-center text-[11.5px] leading-snug text-muted">
                {t("auth.demoNote")}
              </p>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              const next = tab === "signin" ? "signup" : "signin";
              // The dropdown starts from the language the shop is using now.
              if (next === "signup") setSignupLang(lang);
              setTab(next);
              setErrorKey(null);
              setNoticeKey(null);
            }}
            className="mt-3.5 w-full text-center text-[13px] font-semibold text-brand"
          >
            {tab === "signin" ? t("auth.newHere") : t("auth.haveAccount")}
          </button>
        </div>
      </div>
    </div>
  );
}
