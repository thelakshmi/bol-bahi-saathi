import { NextResponse } from "next/server";

import { GST_RATES, ITEM_UNITS, validateItemForm } from "@/lib/billing";
import { storageProvider, upsertItem } from "@/lib/storage";
import type { Item } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ItemRequest = {
  item?: Partial<Item>;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** POST /api/billing/item — add or edit one shelf item. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as ItemRequest;
  const raw = body.item ?? {};

  const invalid = validateItemForm({
    name: raw.name ?? "",
    price: raw.price ?? "",
    stock: raw.stock ?? "",
  });
  if (invalid) {
    return NextResponse.json({ ok: false, error: invalid.key }, { status: 400 });
  }

  const item: Item = {
    id: raw.id?.trim() || crypto.randomUUID(),
    name: (raw.name as string).trim(),
    unit: ITEM_UNITS.includes(raw.unit as Item["unit"]) ? (raw.unit as Item["unit"]) : "pc",
    price: round2(Number(raw.price)),
    stock: round2(Number(raw.stock)),
    gstRate: GST_RATES.includes(raw.gstRate as Item["gstRate"])
      ? (raw.gstRate as Item["gstRate"])
      : 0,
    updatedAt: new Date().toISOString(),
  };

  const storage = storageProvider();

  if (storage === "supabase") {
    try {
      await upsertItem(item);
      return NextResponse.json({ ok: true, storage, item });
    } catch (error) {
      console.error("POST /api/billing/item", error);
      return NextResponse.json({ ok: false, error: "items.errSave" }, { status: 500 });
    }
  }

  // Local mode: the server validates, the browser persists the item.
  return NextResponse.json({ ok: true, storage, item });
}
