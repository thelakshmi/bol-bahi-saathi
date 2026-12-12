import { beforeAll, describe, expect, it } from "vitest";

import { balanceForCustomer } from "@/lib/ledger";
import { createSeedLedger, SEED_ITEMS } from "@/lib/seed";
import type { Bill, Ledger, Transaction } from "@/lib/types";

/**
 * Route-level tests for the billing write paths. The environment is forced to
 * local mode first so no test can ever touch a real Supabase project, even
 * when `.env.local` is present.
 */

let getBilling: () => Promise<Response>;
let postItem: (request: Request) => Promise<Response>;
let postBill: (request: Request) => Promise<Response>;

beforeAll(async () => {
  process.env.SUPABASE_URL = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  ({ GET: getBilling } = await import("@/app/api/billing/route"));
  ({ POST: postItem } = await import("@/app/api/billing/item/route"));
  ({ POST: postBill } = await import("@/app/api/billing/bill/route"));
});

function post(body: unknown) {
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const maggi = { itemId: "i-maggi", name: "Maggi Noodles 4-pack", qty: 2, rate: 56, gstRate: 18 };

describe("GET /api/billing", () => {
  it("serves the seed shelf in local mode", async () => {
    const response = await getBilling();
    const data = (await response.json()) as {
      ok: boolean;
      storage: string;
      items: typeof SEED_ITEMS;
      bills: unknown[];
    };
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.storage).toBe("local");
    expect(data.items).toHaveLength(SEED_ITEMS.length);
    expect(data.items[0]!.gstRate).toBe(SEED_ITEMS[0]!.gstRate);
    expect(data.bills).toEqual([]);
  });
});

describe("POST /api/billing/item", () => {
  it("rejects a nameless item with an i18n key", async () => {
    const response = await postItem(post({ item: { name: "", price: "10", stock: "5" } }));
    const data = (await response.json()) as { ok: boolean; error: string };
    expect(response.status).toBe(400);
    expect(data.ok).toBe(false);
    expect(data.error).toBe("items.errName");
  });

  it("validates and echoes a new item with a generated id", async () => {
    const response = await postItem(
      post({
        item: { name: "  Surf Excel 1 kg  ", unit: "pkt", price: "115", stock: "18", gstRate: 18 },
      }),
    );
    const data = (await response.json()) as {
      ok: boolean;
      storage: string;
      item: Record<string, unknown>;
    };
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.storage).toBe("local");
    expect(data.item.name).toBe("Surf Excel 1 kg");
    expect(data.item.unit).toBe("pkt");
    expect(data.item.price).toBe(115);
    expect(data.item.stock).toBe(18);
    expect(data.item.gstRate).toBe(18);
    expect(String(data.item.id)).toBeTruthy();
    expect(String(data.item.updatedAt)).toBeTruthy();
  });

  it("clamps a bogus unit and GST rate to safe defaults", async () => {
    const response = await postItem(
      post({ item: { name: "Mystery", unit: "barrel", price: "10", stock: "1", gstRate: 99 } }),
    );
    const data = (await response.json()) as { item: { unit: string; gstRate: number } };
    expect(data.item.unit).toBe("pc");
    expect(data.item.gstRate).toBe(0);
  });
});

describe("POST /api/billing/bill", () => {
  it("rejects an empty bill and a zero quantity", async () => {
    const empty = await postBill(post({ bill: { number: 1, mode: "cash", lines: [] } }));
    expect(empty.status).toBe(400);
    expect(((await empty.json()) as { error: string }).error).toBe("bill.errLines");

    const zero = await postBill(
      post({ bill: { number: 1, mode: "cash", lines: [{ ...maggi, qty: 0 }] } }),
    );
    expect(zero.status).toBe(400);
    expect(((await zero.json()) as { error: string }).error).toBe("bill.errQty");
  });

  it("requires a customer for udhaar and rejects unknown ones", async () => {
    const noCustomer = await postBill(
      post({ bill: { number: 1, mode: "udhaar", lines: [maggi] } }),
    );
    expect(noCustomer.status).toBe(400);
    expect(((await noCustomer.json()) as { error: string }).error).toBe("bill.errCustomer");

    const unknown = await postBill(
      post({ bill: { number: 1, mode: "udhaar", customerId: "c-nobody", lines: [maggi] } }),
    );
    expect(unknown.status).toBe(404);
    expect(((await unknown.json()) as { error: string }).error).toBe("bill.errCustomer");
  });

  it("computes totals server-side and leaves the khata alone for cash", async () => {
    const ledger = createSeedLedger();
    const response = await postBill(
      post({
        bill: { number: 4, mode: "cash", customerName: "Walk-in", lines: [maggi] },
        ledger,
      }),
    );
    const data = (await response.json()) as {
      ok: boolean;
      bill: Bill;
      transaction: Transaction | null;
      ledger: Ledger;
    };
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.bill.number).toBe(4);
    expect(data.bill.subtotal).toBe(112);
    expect(data.bill.gst).toBe(20.16);
    expect(data.bill.total).toBe(132.16);
    expect(data.bill.transactionId).toBeNull();
    expect(data.transaction).toBeNull();
    expect(data.ledger.transactions).toHaveLength(ledger.transactions.length);
  });

  it("writes the rounded udhaar row into the khata and returns the balance", async () => {
    const ledger = createSeedLedger();
    const before = balanceForCustomer(ledger.transactions, "c-meena");
    const halfKilo = {
      itemId: "i-atta",
      name: "Aashirvaad Atta 1 kg",
      qty: 0.5,
      rate: 65,
      gstRate: 0,
    };

    const response = await postBill(
      post({
        bill: {
          number: 9,
          mode: "udhaar",
          customerId: "c-meena",
          customerName: "Meena Devi",
          lines: [halfKilo],
        },
        ledger,
      }),
    );
    const data = (await response.json()) as {
      ok: boolean;
      bill: Bill;
      transaction: Transaction;
      balance: number;
      ledger: Ledger;
    };
    expect(response.status).toBe(200);
    expect(data.bill.total).toBe(32.5);
    expect(data.bill.transactionId).toBe(data.transaction.id);
    expect(data.transaction.note).toBe("Bill INV-0009");
    // Half a kilo at ₹32.50 rounds up to ₹33 on the khata — integers only.
    expect(data.transaction.amount).toBe(33);
    expect(data.balance).toBe(before + 33);
    expect(data.ledger.transactions).toHaveLength(ledger.transactions.length + 1);
    expect(data.ledger.transactions.some((row) => row.id === data.transaction.id)).toBe(true);
  });

  it("falls back to the seed ledger when none is posted", async () => {
    const response = await postBill(post({ bill: { number: 2, mode: "cash", lines: [maggi] } }));
    const data = (await response.json()) as { ok: boolean; ledger: Ledger };
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.ledger.customers).toHaveLength(6);
  });
});
