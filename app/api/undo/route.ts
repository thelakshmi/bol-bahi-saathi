import { NextResponse } from "next/server";

import { removeTransaction } from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import { loadLedger, storageProvider, undoEntry } from "@/lib/storage";
import type { Ledger } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type UndoRequest = { transactionId?: string; ledger?: Ledger };

/** "Undo Last Entry" — reverses exactly one row, nothing else. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as UndoRequest;
  const transactionId = body.transactionId?.trim();
  if (!transactionId) {
    return NextResponse.json({ ok: false, error: "transactionId is required" }, { status: 400 });
  }

  const storage = storageProvider();

  if (storage === "supabase") {
    try {
      const { balance } = await undoEntry(transactionId);
      const ledger = await loadLedger();
      return NextResponse.json({ ok: true, storage, balance, ledger });
    } catch (error) {
      console.error("POST /api/undo", error);
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "undo failed" },
        { status: 500 },
      );
    }
  }

  const ledger = body.ledger ?? createSeedLedger();
  return NextResponse.json({ ok: true, storage, ledger: removeTransaction(ledger, transactionId) });
}
