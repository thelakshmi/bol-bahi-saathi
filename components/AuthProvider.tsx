"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
  enterLocalDemo,
  localSession,
  localSignIn,
  localSignOut,
  localSignUp,
  normalizeEmail,
  writeLocalSession,
  type AuthErrorKey,
  type AuthUser,
} from "@/lib/auth";
import type { Lang } from "@/lib/i18n";
import type { AuthMode } from "@/lib/types";

/**
 * Which shopkeeper is at the till — the P2 login layer.
 *
 * Hydration decides the account system once: `/api/capabilities` says
 * `supabase` (server-mediated email login, HttpOnly cookies) or `local`
 * (browser accounts — the keyless demo run). Every method returns i18n error
 * *keys*, never baked strings, so the login screen speaks the shop's
 * language.
 */

/** "confirm" = account created, waiting for the email click. */
export type SignUpOutcome = AuthErrorKey | "confirm" | null;

type AuthValue = {
  /** Session hydration finished — the gate can decide what to render. */
  ready: boolean;
  mode: AuthMode;
  user: AuthUser | null;
  signIn: (email: string, password: string) => Promise<AuthErrorKey | null>;
  signUp: (email: string, password: string, lang: Lang) => Promise<SignUpOutcome>;
  signOut: () => Promise<void>;
  /** One-tap demo account (local mode only). */
  startDemo: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

async function fetchMode(): Promise<AuthMode> {
  try {
    const response = await fetch("/api/capabilities");
    if (!response.ok) return "local";
    const data = (await response.json()) as { auth?: AuthMode };
    return data.auth === "supabase" ? "supabase" : "local";
  } catch {
    // No answer from the server: fall back to the browser-local account system.
    return "local";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<AuthMode>("local");
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const detected = await fetchMode();
      if (cancelled) return;
      setMode(detected);

      if (detected === "local") {
        const session = localSession();
        if (!cancelled) setUser(session?.user ?? null);
      } else {
        try {
          const response = await fetch("/api/auth/session");
          const data = (await response.json()) as { session?: { user: AuthUser } | null };
          if (!cancelled) setUser(data.session?.user ?? null);
        } catch {
          if (!cancelled) setUser(null);
        }
      }
      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthErrorKey | null> => {
      if (mode === "local") {
        const result = await localSignIn(email, password);
        if (!result.ok) return result.error;
        writeLocalSession(result.user.email);
        setUser(result.user);
        return null;
      }
      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizeEmail(email), password }),
        });
        const data = (await response.json()) as {
          ok: boolean;
          error?: AuthErrorKey;
          session?: { user: AuthUser };
        };
        if (!data.ok || !data.session) return data.error ?? "auth.errGeneric";
        setUser(data.session.user);
        return null;
      } catch {
        return "auth.errNetwork";
      }
    },
    [mode],
  );

  const signUp = useCallback(
    async (email: string, password: string, lang: Lang): Promise<SignUpOutcome> => {
      if (mode === "local") {
        const result = await localSignUp(email, password, lang);
        if (!result.ok) return result.error;
        writeLocalSession(result.user.email);
        setUser(result.user);
        return null;
      }
      try {
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizeEmail(email), password, lang }),
        });
        const data = (await response.json()) as {
          ok: boolean;
          error?: AuthErrorKey;
          needsConfirm?: boolean;
          session?: { user: AuthUser };
        };
        if (data.needsConfirm) return "confirm";
        if (!data.ok || !data.session) return data.error ?? "auth.errGeneric";
        setUser(data.session.user);
        return null;
      } catch {
        return "auth.errNetwork";
      }
    },
    [mode],
  );

  const signOut = useCallback(async () => {
    if (mode === "local") {
      localSignOut();
      setUser(null);
      return;
    }
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Cookie clearing needs the server; the client session ends regardless.
    }
    setUser(null);
  }, [mode]);

  const startDemo = useCallback(async () => {
    const result = await enterLocalDemo();
    if (result.ok) setUser(result.user);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ ready, mode, user, signIn, signUp, signOut, startDemo }),
    [ready, mode, user, signIn, signUp, signOut, startDemo],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
