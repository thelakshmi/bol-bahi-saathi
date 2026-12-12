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

/**
 * Is Supabase Auth *reachable* right now — not merely configured?
 *
 * The env can say "configured" while the network says otherwise: an offline
 * laptop, blocked DNS, a paused project. `/api/capabilities` decides which
 * account system the login screen uses, so its `auth` field must reflect
 * availability — otherwise every signup dead-ends on a server that cannot
 * answer. Any HTTP reply counts as reachable (even a 404 proves the path
 * works); only a network-level failure or a hung request counts as not.
 *
 * The verdict is cached (a minute when healthy, two when down) so a page
 * load never pays for more than one probe, and a failure is retried once
 * before it is believed — a cold TLS handshake must not be mistaken for a
 * dead project.
 */
const PROBE_TIMEOUT_MS = 2_500;
const PROBE_POSITIVE_TTL_MS = 60_000;
const PROBE_NEGATIVE_TTL_MS = 120_000;
let probe = { reachableAt: 0, unreachableAt: 0 };

async function probeOnce(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      await fetch(`${process.env.SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: supabaseKey() },
        signal: controller.signal,
        cache: "no-store",
      });
      return true;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

export async function authReachable(): Promise<boolean> {
  if (!authConfigured()) return false;
  const now = Date.now();
  if (now < probe.reachableAt) return true;
  if (now < probe.unreachableAt) return false;

  const reachable = (await probeOnce()) || (await probeOnce());
  const at = Date.now();
  probe = reachable
    ? { reachableAt: at + PROBE_POSITIVE_TTL_MS, unreachableAt: 0 }
    : { reachableAt: 0, unreachableAt: at + PROBE_NEGATIVE_TTL_MS };
  return reachable;
}

/** Test hook — forget the cached probe verdict. */
export function resetAuthProbe() {
  probe = { reachableAt: 0, unreachableAt: 0 };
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
  // supabase-js reports a dead network as an error *object*, not a throw —
  // without this it would surface as the misleading "something went wrong".
  if (/fetch|network|econn|enotfound|etimedout|timed out|abort|socket|getaddrinfo/i.test(message))
    return "auth.errNetwork";
  return "auth.errGeneric";
}
