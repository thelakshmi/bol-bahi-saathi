"use client";

import { AudioLines, Loader2 } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { useLang } from "@/components/LanguageProvider";
import LoginScreen from "@/components/LoginScreen";

/**
 * Session gate: splash while the session hydrates, login screen when nobody
 * is signed in, the app otherwise. Wrapping `<DukaanApp />` keeps every other
 * component free of auth concerns.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { ready, user } = useAuth();
  const { t } = useLang();

  if (!ready) {
    return (
      <div className="app-frame">
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-3xl bg-brand text-[#F6F3EC]">
            <AudioLines size={26} />
          </div>
          <p className="text-[15px] font-bold text-ink">{t("auth.checking")}</p>
          <Loader2 size={18} className="animate-spin text-accent" />
        </div>
      </div>
    );
  }

  if (!user) return <LoginScreen />;

  return <>{children}</>;
}
