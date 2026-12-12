/**
 * Shop accounts — the P2 login layer.
 *
 * Two modes, one interface:
 *
 *  - **supabase**: emails/passwords live in Supabase Auth and are handled by
 *    the `/api/auth/*` routes (server-mediated; the browser only ever sees
 *    HttpOnly cookies — see `lib/authServer.ts`).
 *  - **local**: no Supabase key (the keyless `docker compose up` run, or a
 *    demo on a laptop) — accounts are created in this browser and stored in
 *    `localStorage`, hashed with SHA-256 so a password is never sitting there
 *    in the clear.
 *
 * Local mode is explicitly demo-scoped per AGENTS.md: it is not production
 * credential storage, it just keeps the login screen honest when there is no
 * backend. The same `AuthUser` shape flows out of both modes, so the UI never
 * branches on where the account came from.
 */

import { isLang, type Lang } from "@/lib/i18n";

export type AuthUser = {
  email: string;
  /** Language chosen when the account was created (header can still switch). */
  lang?: Lang | null;
  createdAt?: string;
};

export type AuthSession = { user: AuthUser };

/** Error keys the login UI translates — never pre-baked English strings. */
export type AuthErrorKey =
  | "auth.errEmail"
  | "auth.errPassword"
  | "auth.errCreds"
  | "auth.errTaken"
  | "auth.errNotConfirmed"
  | "auth.errNetwork"
  | "auth.errGeneric";

export type AuthResult = { ok: true; user: AuthUser } | { ok: false; error: AuthErrorKey };

const ACCOUNTS_KEY = "dukaan-saathi-accounts-v1";
const SESSION_KEY = "dukaan-saathi-session-v1";

/** One-tap entry for the keyless demo run. */
export const DEMO_EMAIL = "demo@dukaan.in";

type StoredAccount = {
  email: string;
  hash: string;
  lang: Lang | null;
  createdAt: string;
};

/* -------------------------------------------------------------------------- */
/* Hashing                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * SHA-256 (pure, dependency-free so it runs identically in the browser, in
 * route handlers and in jsdom tests). Demo-scoped: a real deployment should
 * let Supabase Auth own credential storage entirely.
 */
const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value: number, bits: number) {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const bits = bytes.length * 8;
  view.setUint32(padded.length - 8, Math.floor(bits / 0x100000000));
  view.setUint32(padded.length - 4, bits >>> 0);

  const state = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const x = w[i - 15] as number;
      const y = w[i - 2] as number;
      const s0 = (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
      const s1 = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) >>> 0;
      w[i] = (((w[i - 16] as number) + s0 + (w[i - 7] as number) + s1) >>> 0) as number;
    }

    let [a, b, c, d, e, f, g, h] = state as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    for (let i = 0; i < 64; i += 1) {
      const s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + s1 + ch + (SHA_K[i] as number) + (w[i] as number)) >>> 0;
      const s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    state[0] = ((state[0] as number) + a) >>> 0;
    state[1] = ((state[1] as number) + b) >>> 0;
    state[2] = ((state[2] as number) + c) >>> 0;
    state[3] = ((state[3] as number) + d) >>> 0;
    state[4] = ((state[4] as number) + e) >>> 0;
    state[5] = ((state[5] as number) + f) >>> 0;
    state[6] = ((state[6] as number) + g) >>> 0;
    state[7] = ((state[7] as number) + h) >>> 0;
  }

  return state.map((word) => (word >>> 0).toString(16).padStart(8, "0")).join("");
}

/** Password + email bound together, so one leaked hash is one account. */
function passwordHash(email: string, password: string) {
  return sha256Hex(`${email} ${password}`);
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                  */
/* -------------------------------------------------------------------------- */

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

export function isStrongEnough(password: string) {
  return password.length >= 6;
}

/* -------------------------------------------------------------------------- */
/* Local (browser) accounts                                                    */
/* -------------------------------------------------------------------------- */

function hasStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readAccounts(): StoredAccount[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as StoredAccount[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredAccount[]) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Private mode: the account lives for this session only.
  }
}

export async function localSignUp(
  email: string,
  password: string,
  lang: Lang,
): Promise<AuthResult> {
  const normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) return { ok: false, error: "auth.errEmail" };
  if (!isStrongEnough(password)) return { ok: false, error: "auth.errPassword" };

  const accounts = readAccounts();
  if (accounts.some((account) => account.email === normalized)) {
    return { ok: false, error: "auth.errTaken" };
  }

  const account: StoredAccount = {
    email: normalized,
    hash: passwordHash(normalized, password),
    lang: isLang(lang) ? lang : null,
    createdAt: new Date().toISOString(),
  };
  accounts.push(account);
  writeAccounts(accounts);
  return {
    ok: true,
    user: { email: account.email, lang: account.lang, createdAt: account.createdAt },
  };
}

export async function localSignIn(email: string, password: string): Promise<AuthResult> {
  const normalized = normalizeEmail(email);
  const account = readAccounts().find((row) => row.email === normalized);
  if (!account || account.hash !== passwordHash(normalized, password)) {
    return { ok: false, error: "auth.errCreds" };
  }
  return {
    ok: true,
    user: { email: account.email, lang: account.lang, createdAt: account.createdAt },
  };
}

export function localSession(): AuthSession | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const email = (JSON.parse(raw) as { email?: string }).email;
    if (!email) return null;
    const account = readAccounts().find((row) => row.email === email);
    if (!account) return null;
    return { user: { email: account.email, lang: account.lang, createdAt: account.createdAt } };
  } catch {
    return null;
  }
}

export function localSignOut() {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Records the session after a successful sign-in (local mode). */
export function writeLocalSession(email: string) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ email: normalizeEmail(email) }));
  } catch {
    // Private mode: sign-in lasts until the tab closes.
  }
}

/** One-tap demo account — creates it on first use, reuses it after. */
export async function enterLocalDemo(): Promise<AuthResult> {
  const email = normalizeEmail(DEMO_EMAIL);
  const existing = readAccounts().find((row) => row.email === email);
  if (existing) {
    writeLocalSession(email);
    return {
      ok: true,
      user: { email: existing.email, lang: existing.lang, createdAt: existing.createdAt },
    };
  }
  const created = await localSignUp(DEMO_EMAIL, "demo-shop", "hi");
  if (!created.ok) return created;
  writeLocalSession(DEMO_EMAIL);
  return created;
}
