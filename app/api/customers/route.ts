import { NextResponse } from "next/server";

import { makeCustomer } from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import { insertCustomer, loadLedger, storageProvider } from "@/lib/storage";
import type { Customer, Ledger } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CustomerRequest = {
  name?: string;
  locality?: string;
  phone?: string;
  ledger?: Ledger;
};

/** POST /api/customers — a customer the shopkeeper typed in by hand. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as CustomerRequest;
  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json({ ok: false, error: "name is required" }, { status: 400 });
  }

  const phone = (body.phone ?? "").replace(/\D/g, "");
  if (phone && phone.length < 10) {
    return NextResponse.json(
      { ok: false, error: "phone must be at least 10 digits" },
      { status: 400 },
    );
  }

  const customer = makeCustomer({
    name,
    locality: body.locality,
    phone: body.phone,
  });

  const storage = storageProvider();

  if (storage === "supabase") {
    try {
      await insertCustomer(customer);
      const ledger = await loadLedger();
      return NextResponse.json({ ok: true, storage, customer, ledger });
    } catch (error) {
      console.error("POST /api/customers", error);
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "customer insert failed" },
        { status: 500 },
      );
    }
  }

  const ledger = body.ledger ?? createSeedLedger();
  return NextResponse.json({
    ok: true,
    storage,
    customer,
    ledger: { ...ledger, customers: [...ledger.customers, customer] },
  });
}
