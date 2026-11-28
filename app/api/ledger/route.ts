import { NextResponse } from "next/server";

import { createSeedLedger } from "@/lib/seed";
import { isSupabaseConfigured, loadLedger, storageProvider } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The whole khata in one call.
 *
 * With Supabase configured this reads (and, on first run, seeds) the database;
 * without it the client receives the demo seed and keeps its own copy in
 * `localStorage`.
 */
export async function GET() {
  try {
    const ledger = await loadLedger();
    return NextResponse.json({ storage: storageProvider(), ledger });
  } catch (error) {
    // A misconfigured key must not take the demo down.
    console.error("GET /api/ledger", error);
    return NextResponse.json(
      {
        storage: "local",
        ledger: createSeedLedger(),
        fallback: true,
        configured: isSupabaseConfigured(),
        error: error instanceof Error ? error.message : "unknown error",
      },
      { status: 200 },
    );
  }
}
