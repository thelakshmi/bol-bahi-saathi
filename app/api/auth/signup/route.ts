import { NextResponse } from "next/server";

import { DEFAULT_LANG, isLang } from "@/lib/i18n";
import { isValidEmail, isStrongEnough, normalizeEmail } from "@/lib/auth";
import {
  adminClient,
  authClient,
  authConfigured,
  mapAuthError,
  storeTokens,
  userFrom,
} from "@/lib/authServer";

/**
 * `POST /api/auth/signup` — create the shop account, in the chosen language.
 *
 * With the service-role key the account is created already confirmed
 * (`admin.createUser`), so a new shopkeeper signs in immediately. With only
 * the anon key we fall back to `signUp` and report `needsConfirm` when GoTrue
 * wants an email click first. The chosen language rides in `user_metadata`
 * and comes back out through `/api/auth/session`.
 */
export async function POST(request: Request) {
  if (!authConfigured()) {
    return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 503 });
  }

  let body: { email?: unknown; password?: unknown; lang?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 400 });
  }

  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  const lang = isLang(body.lang) ? body.lang : DEFAULT_LANG;

  if (!isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "auth.errEmail" }, { status: 400 });
  }
  if (!isStrongEnough(password)) {
    return NextResponse.json({ ok: false, error: "auth.errPassword" }, { status: 400 });
  }

  const db = authClient();
  if (!db) {
    return NextResponse.json({ ok: false, error: "auth.errGeneric" }, { status: 503 });
  }

  try {
    const admin = adminClient();
    if (admin) {
      const { error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { lang },
      });
      if (error) {
        const key = mapAuthError(error.message);
        return NextResponse.json(
          { ok: false, error: key },
          { status: key === "auth.errTaken" ? 409 : key === "auth.errNetwork" ? 502 : 400 },
        );
      }
    } else {
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: { data: { lang } },
      });
      if (error) {
        const key = mapAuthError(error.message);
        return NextResponse.json(
          { ok: false, error: key },
          { status: key === "auth.errTaken" ? 409 : key === "auth.errNetwork" ? 502 : 400 },
        );
      }
      if (!data.session) {
        // Email confirmation is on and there is no admin key to skip it.
        return NextResponse.json({
          ok: true,
          mode: "supabase",
          needsConfirm: true,
          session: null,
        });
      }
      await storeTokens(data.session.access_token, data.session.refresh_token);
      return NextResponse.json({
        ok: true,
        mode: "supabase",
        session: { user: userFrom(data.session.user) },
      });
    }

    // Admin-created account: sign in through the normal password flow.
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      const key = mapAuthError(error.message);
      return NextResponse.json(
        { ok: false, error: key },
        { status: key === "auth.errNetwork" ? 502 : 401 },
      );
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
