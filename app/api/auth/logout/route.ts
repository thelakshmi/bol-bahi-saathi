import { NextResponse } from "next/server";

import { forgetTokens } from "@/lib/authServer";

/**
 * `POST /api/auth/logout` — drop the HttpOnly session cookies.
 *
 * Stateless by design: clearing the cookies ends the browser session, and the
 * tokens age out on their own (30 days) without a network round trip to
 * GoTrue — which keeps logout instant even when Supabase is unreachable.
 */
export async function POST() {
  await forgetTokens();
  return NextResponse.json({ ok: true });
}
