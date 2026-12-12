import { NextResponse } from "next/server";

import { SEED_ITEMS } from "@/lib/seed";
import { loadBilling, storageProvider } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/billing — the shelf and the bill book. */
export async function GET() {
  const storage = storageProvider();

  if (storage === "supabase") {
    try {
      const { items, bills } = await loadBilling();
      return NextResponse.json({ ok: true, storage, items, bills });
    } catch (error) {
      console.error("GET /api/billing", error);
      // Same outage contract as /api/ledger: report local, the browser runs
      // from its shadow copy, and the database is probed again later.
      return NextResponse.json({
        ok: true,
        storage: "local",
        items: SEED_ITEMS,
        bills: [],
        configured: true,
        fallback: true,
        error: error instanceof Error ? error.message : "billing unavailable",
      });
    }
  }

  return NextResponse.json({ ok: true, storage, items: SEED_ITEMS, bills: [] });
}
