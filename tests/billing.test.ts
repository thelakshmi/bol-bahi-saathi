import { describe, expect, it } from "vitest";

import {
  billMessage,
  billNumberLabel,
  billTotals,
  buildBill,
  decrementStock,
  gstSplit,
  ITEM_UNITS,
  lineGst,
  lineNet,
  lineTotal,
  money,
  nextBillNumber,
  qtyStep,
  round2,
  stockDeltas,
  validateBill,
  validateItemForm,
  whatsappUrl,
} from "@/lib/billing";
import { SEED_ITEMS } from "@/lib/seed";
import type { Bill, BillLine, Item } from "@/lib/types";

/** 2 × Maggi @ ₹56 with 18% GST — the workhorse of these tests. */
const maggi = (over: Partial<BillLine> = {}): BillLine => ({
  itemId: "i-maggi",
  name: "Maggi Noodles 4-pack",
  qty: 2,
  rate: 56,
  gstRate: 18,
  ...over,
});

describe("money and labels", () => {
  it("prints invoice-style rupees with two decimals", () => {
    expect(money(65)).toBe("₹65.00");
    expect(money(32.5)).toBe("₹32.50");
    expect(money(296.82)).toBe("₹296.82");
    expect(money(1234.5)).toBe("₹1,234.50");
  });

  it("zero-pads the bill number", () => {
    expect(billNumberLabel(7)).toBe("INV-0007");
    expect(billNumberLabel(1234)).toBe("INV-1234");
  });

  it("rounds to two decimals without drift", () => {
    expect(round2(1 / 3)).toBe(0.33);
    expect(round2(32.5)).toBe(32.5);
  });
});

describe("line and bill math", () => {
  it("computes net, GST and total per line", () => {
    const line = maggi();
    expect(lineNet(line)).toBe(112);
    expect(lineGst(line)).toBe(20.16);
    expect(lineTotal(line)).toBe(132.16);
  });

  it("handles half-unit loose goods", () => {
    const line = maggi({ qty: 0.5, rate: 65, gstRate: 0, itemId: "i-atta", name: "Atta" });
    expect(lineNet(line)).toBe(32.5);
    expect(lineGst(line)).toBe(0);
    expect(lineTotal(line)).toBe(32.5);
  });

  it("sums mixed GST slabs into subtotal, GST and total", () => {
    const totals = billTotals([
      maggi(), // 112 + 20.16
      maggi({ itemId: "i-oil", name: "Oil", qty: 1, rate: 149, gstRate: 5 }), // 149 + 7.45
      maggi({ itemId: "i-atta", name: "Atta", qty: 1, rate: 65, gstRate: 0 }), // 65
    ]);
    expect(totals.subtotal).toBe(326);
    expect(totals.gst).toBe(27.61);
    expect(totals.total).toBe(353.61);
  });

  it("splits GST into CGST + SGST that add back exactly", () => {
    for (const gst of [27.61, 10.07, 1.5, 99.99]) {
      const split = gstSplit(gst);
      expect(round2(split.cgst + split.sgst)).toBe(gst);
      expect(split.cgst).toBeGreaterThan(0);
    }
    expect(gstSplit(0)).toEqual({ cgst: 0, sgst: 0 });
  });
});

describe("stock", () => {
  it("aggregates deltas per item across lines", () => {
    const deltas = stockDeltas([
      maggi(),
      maggi({ qty: 0.5 }),
      maggi({ itemId: "i-oil", name: "Oil", qty: 1, rate: 149, gstRate: 5 }),
    ]);
    expect(deltas).toEqual([
      { itemId: "i-maggi", qty: 2.5 },
      { itemId: "i-oil", qty: 1 },
    ]);
  });

  it("decrements counters, allows oversell, leaves other items alone", () => {
    const items: Item[] = [
      { ...SEED_ITEMS[0]!, stock: 24 }, // atta
      { ...SEED_ITEMS[3]!, stock: 30 }, // maggi
      { ...SEED_ITEMS[1]!, stock: 40 }, // milk, untouched
    ];
    const after = decrementStock(items, [
      maggi({ itemId: items[0]!.id, name: items[0]!.name, qty: 2.5 }),
      maggi({ qty: 40 }), // sold more than the shelf holds
    ]);
    expect(after[0]!.stock).toBe(21.5);
    expect(after[1]!.stock).toBe(-10);
    expect(after[2]).toBe(items[2]); // untouched item keeps its identity
  });

  it("derives the next bill number from the book", () => {
    const bill = (number: number) =>
      buildBill({ number, customerId: null, customerName: "", lines: [maggi()], mode: "cash" });
    expect(nextBillNumber([])).toBe(1);
    expect(nextBillNumber([bill(3), bill(7)])).toBe(8);
  });
});

describe("buildBill", () => {
  it("recomputes totals and fills in id, date and null transaction", () => {
    const bill = buildBill({
      number: 7,
      customerId: null,
      customerName: "",
      lines: [maggi()],
      mode: "cash",
    });
    expect(bill.subtotal).toBe(112);
    expect(bill.gst).toBe(20.16);
    expect(bill.total).toBe(132.16);
    expect(bill.id).toBeTruthy();
    expect(Number.isNaN(Date.parse(bill.createdAt))).toBe(false);
    expect(bill.transactionId).toBeNull();
  });

  it("keeps an explicit transaction id for udhaar bills", () => {
    const bill = buildBill({
      number: 8,
      customerId: "c-meena",
      customerName: "Meena Devi",
      lines: [maggi()],
      mode: "udhaar",
      transactionId: "tx-1",
    });
    expect(bill.transactionId).toBe("tx-1");
    expect(bill.mode).toBe("udhaar");
  });
});

describe("validation", () => {
  it("checks the item form", () => {
    expect(validateItemForm({ name: "", price: "10", stock: "5" })?.key).toBe("items.errName");
    expect(validateItemForm({ name: "Atta", price: "-1", stock: "5" })?.key).toBe("items.errPrice");
    expect(validateItemForm({ name: "Atta", price: "abc", stock: "5" })?.key).toBe(
      "items.errPrice",
    );
    expect(validateItemForm({ name: "Atta", price: "65", stock: "-2" })?.key).toBe(
      "items.errStock",
    );
    expect(validateItemForm({ name: " Atta ", price: "65", stock: "24" })).toBeNull();
  });

  it("checks the bill before it is written", () => {
    expect(validateBill({ lines: [], mode: "cash", customerId: null })?.key).toBe("bill.errLines");
    expect(validateBill({ lines: [maggi({ qty: 0 })], mode: "cash", customerId: null })?.key).toBe(
      "bill.errQty",
    );
    expect(validateBill({ lines: [maggi()], mode: "udhaar", customerId: null })?.key).toBe(
      "bill.errCustomer",
    );
    expect(validateBill({ lines: [maggi()], mode: "cash", customerId: null })).toBeNull();
    expect(validateBill({ lines: [maggi()], mode: "udhaar", customerId: "c-meena" })).toBeNull();
  });

  it("steps loose goods by half and packed goods by one", () => {
    expect(qtyStep("kg")).toBe(0.5);
    expect(qtyStep("l")).toBe(0.5);
    expect(qtyStep("ml")).toBe(0.5);
    expect(qtyStep("pc")).toBe(1);
    expect(qtyStep("pkt")).toBe(1);
    expect(qtyStep("dozen")).toBe(1);
  });
});

describe("receipt text", () => {
  const bill: Bill = buildBill({
    number: 7,
    customerId: null,
    customerName: "",
    lines: [maggi()],
    mode: "cash",
    createdAt: "2026-12-12T10:56:00.000Z",
  });

  it("builds an English WhatsApp message for a cash bill", () => {
    const text = billMessage(bill, { shopName: "Raju Kirana Store", lang: "en" });
    expect(text).toContain("Raju Kirana Store");
    expect(text).toContain("INV-0007");
    expect(text).toContain("Maggi Noodles 4-pack");
    expect(text).toContain("₹112.00");
    expect(text).toContain("₹132.16");
    expect(text).toContain("Paid: Cash");
    expect(text).not.toContain("due");
  });

  it("marks udhaar bills as still due", () => {
    const udhaar = buildBill({
      number: 8,
      customerId: "c-meena",
      customerName: "Meena Devi",
      lines: [maggi()],
      mode: "udhaar",
      createdAt: "2026-12-12T10:56:00.000Z",
    });
    const text = billMessage(udhaar, { shopName: "X", lang: "en" });
    expect(text).toContain("Udhaar");
    expect(text).toContain("due");
    expect(text).not.toContain("Paid:");
  });

  it("localizes the labels", () => {
    const kn = billMessage(bill, { shopName: "X", lang: "kn" });
    expect(kn).toContain("ಒಟ್ಟು"); // bill.total
    expect(kn).toContain("ನಗದು"); // bill.cash
    const hi = billMessage(bill, { shopName: "X", lang: "hi" });
    expect(hi).toContain("कुल");
  });

  it("builds a wa.me link with the digits and encoded text", () => {
    expect(whatsappUrl("+91 98765 43210", "hi ₹10")).toBe(
      "https://wa.me/919876543210?text=hi%20%E2%82%B910",
    );
  });
});

describe("seed shelf", () => {
  it("holds ten believable items across every GST slab", () => {
    expect(SEED_ITEMS).toHaveLength(10);
    const ids = SEED_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);

    const rates = new Set(SEED_ITEMS.map((item) => item.gstRate));
    expect([...rates].sort((a, b) => a - b)).toEqual([0, 5, 12, 18]);

    for (const item of SEED_ITEMS) {
      expect(ITEM_UNITS).toContain(item.unit);
      expect(item.name).toBeTruthy();
      expect(item.price).toBeGreaterThan(0);
      expect(item.stock).toBeGreaterThanOrEqual(0);
    }
  });
});
