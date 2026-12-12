"use client";

import { AudioLines, Loader2 } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import LoginScreen from "@/components/LoginScreen";
import { t } from "@/lib/i18n";

/**
 * Session gate: splash while the session hydrates, login screen when nobody
 * is signed in, the app otherwise. Wrapping `<DukaanApp />` keeps every other
 * component free of auth concerns. The splash speaks English like the login
 * screen — the shop's language starts once it is inside the app.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { ready, user } = useAuth();

  if (!ready) {
    return (
      <div className="app-frame">
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-3xl bg-brand text-[#F6F3EC]">
            <AudioLines size={26} />
          </div>
          <p className="text-[15px] font-bold text-ink">{t("en", "auth.checking")}</p>
          <Loader2 size={18} className="animate-spin text-accent" />
        </div>
      </div>
    );
  }

  if (!user) return <LoginScreen />;

  return <>{children}</>;
}
