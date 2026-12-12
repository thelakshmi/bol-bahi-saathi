/** Pure billing math: items, stock, GST splits, bill building, WhatsApp text. */

import { dateTimeLabel } from "@/lib/format";
import { t, type Lang, type StringKey } from "@/lib/i18n";
import type { Bill, BillLine, BillMode, GstRate, Item, ItemUnit } from "@/lib/types";

export const GST_RATES: readonly GstRate[] = [0, 5, 12, 18] as const;
export const ITEM_UNITS: readonly ItemUnit[] = [
  "kg",
  "g",
  "l",
  "ml",
  "pc",
  "pkt",
  "dozen",
] as const;

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Invoice-style money: always two decimals, Indian grouping. */
export function money(n: number) {
  return `₹${round2(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** "INV-0007" — the number printed on the receipt. */
export function billNumberLabel(number: number) {
  return `INV-${String(number).padStart(4, "0")}`;
}

/** Loose goods step by half units; packed goods by one. */
export function qtyStep(unit: ItemUnit) {
  return unit === "kg" || unit === "g" || unit === "l" || unit === "ml" ? 0.5 : 1;
}

export function lineNet(line: BillLine) {
  return round2(line.qty * line.rate);
}

export function lineGst(line: BillLine) {
  return round2((line.qty * line.rate * line.gstRate) / 100);
}

export function lineTotal(line: BillLine) {
  return round2(lineNet(line) + lineGst(line));
}

export function billTotals(lines: BillLine[]) {
  const subtotal = round2(lines.reduce((sum, line) => sum + line.qty * line.rate, 0));
  const gst = round2(
    lines.reduce((sum, line) => sum + (line.qty * line.rate * line.gstRate) / 100, 0),
  );
  return { subtotal, gst, total: round2(subtotal + gst) };
}

/** Intra-state split; the half-paisa oddity lands on SGST so both add back up. */
export function gstSplit(gst: number) {
  const cgst = round2(gst / 2);
  return { cgst, sgst: round2(gst - cgst) };
}

/** Units sold per item across the bill, e.g. two lines of the same atta. */
export function stockDeltas(lines: BillLine[]) {
  const byId = new Map<string, number>();
  for (const line of lines) {
    byId.set(line.itemId, round2((byId.get(line.itemId) ?? 0) + line.qty));
  }
  return [...byId.entries()].map(([itemId, qty]) => ({ itemId, qty }));
}

/** New stock values after a bill; oversell is allowed (stock can go negative). */
export function decrementStock(items: Item[], lines: BillLine[]): Item[] {
  const deltas = new Map(stockDeltas(lines).map((entry) => [entry.itemId, entry.qty]));
  return items.map((item) => {
    const qty = deltas.get(item.id);
    if (!qty) return item;
    return { ...item, stock: round2(item.stock - qty), updatedAt: new Date().toISOString() };
  });
}

export function nextBillNumber(bills: Bill[]) {
  return bills.reduce((max, bill) => Math.max(max, bill.number), 0) + 1;
}

export type BuildBillInput = {
  number: number;
  customerId: string | null;
  customerName: string;
  lines: BillLine[];
  mode: BillMode;
  id?: string;
  createdAt?: string;
  transactionId?: string | null;
};

/** Totals are always recomputed here — never trusted from the form. */
export function buildBill(input: BuildBillInput): Bill {
  const { subtotal, gst, total } = billTotals(input.lines);
  return {
    id: input.id ?? crypto.randomUUID(),
    number: input.number,
    customerId: input.customerId,
    customerName: input.customerName,
    lines: input.lines,
    subtotal,
    gst,
    total,
    mode: input.mode,
    createdAt: input.createdAt ?? new Date().toISOString(),
    transactionId: input.transactionId ?? null,
  };
}

export type ValidationError = { key: StringKey; vars?: Record<string, string | number> };

export function validateItemForm(input: {
  name: string;
  price: string | number;
  stock: string | number;
}): ValidationError | null {
  if (!input.name.trim()) return { key: "items.errName" };
  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 0) return { key: "items.errPrice" };
  const stock = Number(input.stock);
  if (!Number.isFinite(stock) || stock < 0) return { key: "items.errStock" };
  return null;
}

export function validateBill(input: {
  lines: BillLine[];
  mode: BillMode;
  customerId: string | null;
}): ValidationError | null {
  if (!input.lines.length) return { key: "bill.errLines" };
  if (input.lines.some((line) => !(line.qty > 0) || !(line.rate >= 0)))
    return { key: "bill.errQty" };
  if (input.mode === "udhaar" && !input.customerId) return { key: "bill.errCustomer" };
  return null;
}

/* -------------------------------------------------------------------------- */
/* Receipt text                                                                */
/* -------------------------------------------------------------------------- */

export type BillMessageOptions = { shopName: string; lang: Lang };

/** The WhatsApp message body for a finished bill. */
export function billMessage(bill: Bill, { shopName, lang }: BillMessageOptions) {
  const lines = bill.lines.map(
    (line) => `${line.qty} × ${line.name} @ ${money(line.rate)} = ${money(lineTotal(line))}`,
  );
  const split = gstSplit(bill.gst);
  const payment =
    bill.mode === "udhaar"
      ? `${t(lang, "bill.udhaar")}: ${money(bill.total)} ${t(lang, "bill.due")}`
      : `${t(lang, "bill.paidBy")} ${t(lang, bill.mode === "cash" ? "bill.cash" : "bill.upi")}`;

  return [
    shopName,
    `${billNumberLabel(bill.number)} · ${dateTimeLabel(bill.createdAt, lang)}`,
    "",
    ...lines,
    "",
    `${t(lang, "bill.subtotal")} ${money(bill.subtotal)}`,
    `${t(lang, "items.gst")} ${money(bill.gst)} (${t(lang, "bill.cgst")} ${money(split.cgst)} + ${t(
      lang,
      "bill.sgst",
    )} ${money(split.sgst)})`,
    `${t(lang, "bill.total")} ${money(bill.total)}`,
    payment,
  ].join("\n");
}

export function whatsappUrl(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
