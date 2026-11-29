import { beforeAll, describe, expect, it } from "vitest";

import { createSeedLedger } from "@/lib/seed";

/**
 * Route-level tests for the hand-typed write paths (add customer, manual entry,
 * undo). The environment is forced to local mode first so no test can ever touch
 * a real Supabase project, even when `.env.local` is present.
 */

let addCustomer: (request: Request) => Promise<Response>;
let addEntry: (request: Request) => Promise<Response>;
let undo: (request: Request) => Promise<Response>;

beforeAll(async () => {
  process.env.SUPABASE_URL = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  ({ POST: addCustomer } = await import("@/app/api/customers/route"));
  ({ POST: addEntry } = await import("@/app/api/entries/route"));
  ({ POST: undo } = await import("@/app/api/undo/route"));
});

function post(body: unknown) {
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/customers", () => {
  it("appends a hand-typed customer to the posted ledger", async () => {
    const response = await addCustomer(
      post({
        name: "Sunita Devi",
        locality: "Kothrud",
        phone: "9876543210",
        ledger: createSeedLedger(),
      }),
    );
    const data = (await response.json()) as {
      ok: boolean;
      customer: { id: string; initials: string; phone: string };
      ledger: { customers: unknown[] };
    };
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.customer.initials).toBe("SD");
    expect(data.customer.phone).toBe("919876543210");
    expect(data.ledger.customers).toHaveLength(7);
  });

  it("rejects a missing name and a too-short phone", async () => {
    expect((await addCustomer(post({ ledger: createSeedLedger() }))).status).toBe(400);
    expect(
      (await addCustomer(post({ name: "A", phone: "123", ledger: createSeedLedger() }))).status,
    ).toBe(400);
  });
});

describe("POST /api/entries", () => {
  it("writes a manual udhaar and returns the running balance", async () => {
    const response = await addEntry(
      post({ customerId: "c-meena", amount: 450, type: "credit", ledger: createSeedLedger() }),
    );
    const data = (await response.json()) as {
      ok: boolean;
      balance: number;
      transaction: { id: string; type: string; amount: number; note: string };
      ledger: { transactions: unknown[] };
    };
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.transaction.amount).toBe(450);
    expect(data.transaction.note).toBe("Udhaar likha gaya");
    expect(data.balance).toBeGreaterThan(0);
    expect(data.ledger.transactions).toHaveLength(22);

    // …and that exact row can be undone through the same ledger it came from.
    const undoResponse = await undo(
      post({ transactionId: data.transaction.id, ledger: data.ledger }),
    );
    const undoData = (await undoResponse.json()) as {
      ok: boolean;
      ledger: { transactions: unknown[] };
    };
    expect(undoData.ok).toBe(true);
    expect(undoData.ledger.transactions).toHaveLength(21);
  });

  it("rejects bad amounts, bad types and unknown customers", async () => {
    const ledger = createSeedLedger();
    expect(
      (await addEntry(post({ customerId: "c-meena", amount: 0, type: "credit", ledger }))).status,
    ).toBe(400);
    expect(
      (await addEntry(post({ customerId: "c-meena", amount: 10, type: "gift", ledger }))).status,
    ).toBe(400);
    expect(
      (await addEntry(post({ customerId: "c-nobody", amount: 10, type: "credit", ledger }))).status,
    ).toBe(404);
  });
});
