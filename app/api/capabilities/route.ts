import { NextResponse } from "next/server";

import { authReachable } from "@/lib/authServer";
import { capabilities } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * What the client needs to know about the live providers.
 *
 * `auth` reports *available*, not merely *configured*: when Supabase Auth is
 * set but unreachable (offline dev laptop, blocked DNS, paused project), the
 * login screen must use browser-local accounts instead of dead-ending on a
 * server that cannot answer. Storage keeps saying "supabase" — the storage
 * layer probes per request and falls back on its own, with a notice.
 */
export async function GET() {
  const caps = capabilities();
  const auth = caps.auth === "supabase" && (await authReachable()) ? "supabase" : "local";
  return NextResponse.json({ ...caps, auth });
}
