import { NextResponse } from "next/server";

import { isValidEmail, normalizeEmail } from "@/lib/auth";
import { authClient, authConfigured, mapAuthError, storeTokens, userFrom } from "@/lib/authServer";

/**
 * `POST /api/auth/login` — email + password, server-mediated.
 *
 * On success the tokens land in HttpOnly cookies; the response body only ever
 * carries the safe `AuthUser` shape. Errors come back as i18n keys.
 */
export async function POST(request: Request) {
  if (!authConfigured()) {
    return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 503 });
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "");
  if (!isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "auth.errEmail" }, { status: 400 });
  }
  if (!password) {
    return NextResponse.json({ ok: false, error: "auth.errPassword" }, { status: 400 });
  }

  const db = authClient();
  if (!db) {
    return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 503 });
  }

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: normalizeEmail(email),
      password,
    });
    if (error) {
      const key = mapAuthError(error.message);
      return NextResponse.json(
        { ok: false, error: key },
        { status: key === "auth.errNetwork" ? 502 : 401 },
      );
    }
    if (!data.session) {
      return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 500 });
    }
    await storeTokens(data.session.access_token, data.session.refresh_token);
    return NextResponse.json({
      ok: true,
      mode: "supabase",
      session: { user: userFrom(data.session.user) },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "auth.errNetwork" }, { status: 502 });
  }
}
