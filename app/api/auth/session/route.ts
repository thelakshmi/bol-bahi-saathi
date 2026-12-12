import { NextResponse } from "next/server";

import {
  authClient,
  authConfigured,
  forgetTokens,
  readTokens,
  storeTokens,
  userFrom,
} from "@/lib/authServer";

/**
 * `GET /api/auth/session` — who is signed in?
 *
 * `mode` tells the client which account system to use: `local` means no
 * Supabase key (or it went away), and the browser keeps its own accounts.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  if (!authConfigured()) {
    return NextResponse.json({ ok: true, mode: "local", session: null });
  }

  const { access, refresh } = await readTokens();
  if (!access || !refresh) {
    return NextResponse.json({ ok: true, mode: "supabase", session: null });
  }

  const db = authClient();
  if (!db) return NextResponse.json({ ok: true, mode: "local", session: null });

  try {
    // setSession validates the pair and refreshes an expired access token.
    const { data, error } = await db.auth.setSession({
      access_token: access,
      refresh_token: refresh,
    });
    if (error || !data.session) {
      await forgetTokens();
      return NextResponse.json({ ok: true, mode: "supabase", session: null });
    }
    if (data.session.access_token !== access || data.session.refresh_token !== refresh) {
      await storeTokens(data.session.access_token, data.session.refresh_token);
    }
    return NextResponse.json({
      ok: true,
      mode: "supabase",
      session: { user: userFrom(data.session.user) },
    });
  } catch {
    // Supabase unreachable: report signed-out rather than hanging the splash.
    return NextResponse.json({ ok: true, mode: "supabase", session: null });
  }
}
