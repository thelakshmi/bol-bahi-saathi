/**
 * Server half of the P2 login: Supabase Auth + HttpOnly session cookies.
 *
 * The browser never sees a Supabase key or a JWT — `/api/auth/*` handles the
 * auth API calls and parks the access/refresh tokens in `HttpOnly` cookies
 * (`ds-access-token` / `ds-refresh-token`). Session validation goes through
 * `setSession`, which transparently refreshes an expired access token.
 *
 * When Supabase is not configured every helper reports that, and the routes
 * answer `mode: "local"` so the client falls back to browser-local accounts —
 * the same path the keyless `docker compose up` run takes.
 */

import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabaseKey } from "@/lib/env";
import { isLang } from "@/lib/i18n";
import type { AuthErrorKey, AuthUser } from "@/lib/auth";

export const ACCESS_COOKIE = "ds-access-token";
export const REFRESH_COOKIE = "ds-refresh-token";

/** Sessions last a month — a shop tablet should not ask for a password daily. */
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export function authConfigured() {
  return Boolean(process.env.SUPABASE_URL && supabaseKey());
}

/** Service-role key present → new accounts can be confirmed instantly. */
export function hasServiceRole() {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

const AUTH_OPTIONS = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

/** Client for sign-in / sign-up — any configured key can call the auth API. */
export function authClient(): SupabaseClient | null {
  if (!authConfigured()) return null;
  return createClient(process.env.SUPABASE_URL as string, supabaseKey(), AUTH_OPTIONS);
}

/** Admin client (service role only) — `admin.createUser` confirms instantly. */
export function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!process.env.SUPABASE_URL || !key) return null;
  return createClient(process.env.SUPABASE_URL, key, AUTH_OPTIONS);
}

export async function readTokens() {
  const jar = await cookies();
  return {
    access: jar.get(ACCESS_COOKIE)?.value ?? "",
    refresh: jar.get(REFRESH_COOKIE)?.value ?? "",
  };
}

export async function storeTokens(access: string, refresh: string) {
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  const base = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure,
    maxAge: COOKIE_MAX_AGE,
  };
  jar.set(ACCESS_COOKIE, access, base);
  jar.set(REFRESH_COOKIE, refresh, base);
}

export async function forgetTokens() {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

/** GoTrue user → the one `AuthUser` shape the whole app speaks. */
export function userFrom(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
  created_at?: string;
}): AuthUser {
  const rawLang = user.user_metadata?.lang;
  return {
    email: (user.email ?? "").toLowerCase(),
    lang: isLang(rawLang) ? rawLang : null,
    createdAt: user.created_at,
  };
}

/** GoTrue error message → the i18n key the login screen shows. */
export function mapAuthError(message: string): AuthErrorKey {
  if (/invalid login credentials/i.test(message)) return "auth.errCreds";
  if (/email not confirmed/i.test(message)) return "auth.errNotConfirmed";
  if (/already (registered|exists)|user_already_exists/i.test(message)) return "auth.errTaken";
  return "auth.errGeneric";
}
