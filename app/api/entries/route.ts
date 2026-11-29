import { NextResponse } from "next/server";

import { applyTransaction, balanceForCustomer, makeTransaction } from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import { loadLedger, storageProvider, writeEntry } from "@/lib/storage";
import type { Ledger, Transaction } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type EntryRequest = {
  customerId?: string;
  amount?: number;
  type?: "credit" | "payment";
  note?: string;
  ledger?: Ledger;
};

/** POST /api/entries — a manual udhaar/jama row, typed instead of spoken. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as EntryRequest;
  const customerId = body.customerId?.trim();
  const amount = Math.round(Number(body.amount));
  const type = body.type;

  if (!customerId) {
    return NextResponse.json({ ok: false, error: "customerId is required" }, { status: 400 });
  }
  if (!(amount > 0)) {
    return NextResponse.json({ ok: false, error: "amount must be positive" }, { status: 400 });
  }
  if (type !== "credit" && type !== "payment") {
    return NextResponse.json(
      { ok: false, error: "type must be credit or payment" },
      { status: 400 },
    );
  }

  const transaction = makeTransaction({
    customerId,
    amount,
    type,
    note: body.note?.trim() || (type === "credit" ? "Udhaar likha gaya" : "Jama kiya gaya"),
  });

  const storage = storageProvider();

  if (storage === "supabase") {
    try {
      const { balance } = await writeEntry(transaction);
      const ledger = await loadLedger();
      return NextResponse.json({ ok: true, storage, transaction, balance, ledger });
    } catch (error) {
      console.error("POST /api/entries", error);
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "entry failed" },
        { status: 500 },
      );
    }
  }

  const ledger = body.ledger ?? createSeedLedger();
  if (!ledger.customers.some((customer) => customer.id === customerId)) {
    return NextResponse.json({ ok: false, error: "unknown customer" }, { status: 404 });
  }
  const next = applyTransaction(ledger, transaction);
  return NextResponse.json({
    ok: true,
    storage,
    transaction,
    balance: balanceForCustomer(next.transactions, customerId),
    ledger: next,
  });
}

export type { EntryRequest };
