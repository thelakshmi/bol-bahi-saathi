import { NextResponse } from "next/server";

import { billNumberLabel, buildBill, GST_RATES, validateBill } from "@/lib/billing";
import { applyTransaction, balanceForCustomer, makeTransaction } from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import { loadLedger, nextBillNumberRemote, storageProvider, writeBill } from "@/lib/storage";
import type { BillLine, BillMode, Ledger, Transaction } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BillRequest = {
  bill?: {
    number?: number;
    customerId?: string | null;
    customerName?: string;
    lines?: BillLine[];
    mode?: BillMode;
  };
  /** Stock to subtract per item (`{itemId, qty}`), computed by the client. */
  stock?: { itemId: string; qty: number }[];
  ledger?: Ledger;
};

function sanitizeStock(raw: unknown): { itemId: string; qty: number }[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      const row = entry as { itemId?: unknown; qty?: unknown } | null;
      return { itemId: String(row?.itemId ?? ""), qty: Number(row?.qty) };
    })
    .filter((entry) => entry.itemId && Number.isFinite(entry.qty) && entry.qty > 0);
}

/**
 * POST /api/billing/bill — create a bill. Totals are recomputed from the
 * lines here (never trusted from the form); udhaar bills also write the khata
 * row, and the stock counters move, in the same call.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as BillRequest;
  const input = body.bill ?? {};
  const mode = input.mode;

  if (mode !== "cash" && mode !== "upi" && mode !== "udhaar") {
    return NextResponse.json({ ok: false, error: "bill.errSave" }, { status: 400 });
  }

  const rawLines = Array.isArray(input.lines) ? input.lines : [];
  const lines: BillLine[] = [];
  for (const line of rawLines) {
    const qty = Number(line?.qty);
    const rate = Number(line?.rate);
    const gstRate = Number(line?.gstRate);
    if (!line?.itemId || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate < 0) {
      return NextResponse.json({ ok: false, error: "bill.errQty" }, { status: 400 });
    }
    lines.push({
      itemId: String(line.itemId),
      name: String(line.name ?? ""),
      qty,
      rate,
      gstRate: GST_RATES.includes(gstRate as BillLine["gstRate"])
        ? (gstRate as BillLine["gstRate"])
        : 0,
    });
  }

  const customerId = input.customerId?.trim() || null;
  const validation = validateBill({ lines, mode, customerId });
  if (validation) {
    return NextResponse.json(
      { ok: false, error: validation.key, vars: validation.vars },
      { status: 400 },
    );
  }

  const customerName = input.customerName?.trim() || "";
  const storage = storageProvider();

  if (storage === "supabase") {
    try {
      const number = await nextBillNumberRemote();
      const bill = buildBill({ number, customerId, customerName, lines, mode });
      if (mode === "udhaar") bill.transactionId = crypto.randomUUID();

      const { balance } = await writeBill(
        bill,
        sanitizeStock(body.stock),
        `Bill ${billNumberLabel(number)}`,
      );
      // Cash/UPI bills never touch the khata; udhaar ones change a balance.
      const ledger = mode === "udhaar" ? await loadLedger() : undefined;
      return NextResponse.json({ ok: true, storage, bill, balance, ledger });
    } catch (error) {
      console.error("POST /api/billing/bill", error);
      return NextResponse.json({ ok: false, error: "bill.errSave" }, { status: 500 });
    }
  }

  // Local mode: the posted ledger receives the udhaar row, like /api/entries.
  const number = Math.max(1, Math.floor(Number(input.number) || 1));
  const ledger = body.ledger ?? createSeedLedger();
  if (mode === "udhaar" && !customerId) {
    return NextResponse.json({ ok: false, error: "bill.errCustomer" }, { status: 400 });
  }
  if (mode === "udhaar" && !ledger.customers.some((customer) => customer.id === customerId)) {
    return NextResponse.json({ ok: false, error: "bill.errCustomer" }, { status: 404 });
  }

  const bill = buildBill({ number, customerId, customerName, lines, mode });

  let next = ledger;
  let transaction: Transaction | null = null;
  let balance: number | null = null;
  if (mode === "udhaar") {
    transaction = makeTransaction({
      customerId: customerId as string,
      amount: Math.round(bill.total),
      type: "credit",
      note: `Bill ${billNumberLabel(number)}`,
    });
    bill.transactionId = transaction.id;
    next = applyTransaction(ledger, transaction);
    balance = balanceForCustomer(next.transactions, customerId as string);
  }

  return NextResponse.json({ ok: true, storage, bill, transaction, balance, ledger: next });
}
