import { describe, expect, it } from "vitest";

import {
  balanceForCustomer,
  balanceForCustomer as balance,
  initialsFor,
  makeCustomer,
  normalizePhone,
  outstandingTotal,
  slugify,
  summaryFor,
  todayTransactions,
  totalsForDay,
  whatsappReminder,
} from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import type { Transaction } from "@/lib/types";

const ledger = createSeedLedger();

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    customerId: "c-meena",
    amount: 100,
    type: "credit",
    note: "test",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("seed ledger", () => {
  it("ships six customers including two Rameshs in different localities", () => {
    const rameshs = ledger.customers.filter((customer) => customer.name.startsWith("Ramesh"));
    expect(rameshs).toHaveLength(2);
    expect(new Set(rameshs.map((customer) => customer.locality)).size).toBe(2);
    expect(ledger.customers.length).toBeGreaterThanOrEqual(5);
  });

  it("leaves everyone with a believable positive baki", () => {
    for (const customer of ledger.customers) {
      expect(balanceForCustomer(ledger.transactions, customer.id)).toBeGreaterThan(0);
    }
  });

  it("never seeds an entry in the future", () => {
    const now = Date.now();
    for (const transaction of ledger.transactions) {
      expect(new Date(transaction.createdAt).getTime()).toBeLessThanOrEqual(now);
    }
  });
});

describe("ledger maths", () => {
  it("adds credits and subtracts payments", () => {
    const transactions = [tx({ amount: 500 }), tx({ amount: 200, type: "payment" })];
    expect(balance(transactions, "c-meena")).toBe(300);
    expect(outstandingTotal(transactions)).toBe(300);
  });

  it("groups today's entries", () => {
    const today = totalsForDay(ledger.transactions);
    expect(today.credit).toBeGreaterThan(0);
    expect(today.payment).toBeGreaterThanOrEqual(0);
    expect(todayTransactions(ledger.transactions).length).toBeGreaterThan(0);
  });

  it("summarises for the header card", () => {
    const summary = summaryFor(ledger);
    expect(summary.customerCount).toBe(6);
    expect(summary.outstanding).toBeGreaterThan(0);
    expect(summary.todayCredit).toBeGreaterThan(0);
  });
});

describe("whatsapp reminder", () => {
  it("opens wa.me with a pre-filled balance message", () => {
    const customer = ledger.customers.find((item) => item.id === "c-ramesh-patil");
    if (!customer) throw new Error("seed customer missing");
    const link = whatsappReminder(customer, 1220);
    expect(link.startsWith("https://wa.me/91")).toBe(true);
    expect(decodeURIComponent(link)).toContain("1,220");
    expect(decodeURIComponent(link)).toContain(customer.name);
  });
});

describe("hand-typed customers", () => {
  it("normalises Indian mobile numbers to 91-prefixed digits", () => {
    expect(normalizePhone("9876543210")).toBe("919876543210");
    expect(normalizePhone("09876543210")).toBe("919876543210");
    expect(normalizePhone("+91 98765 43210")).toBe("919876543210");
  });

  it("derives initials and a URL-safe id from the name", () => {
    expect(initialsFor("Ramesh Patil")).toBe("RP");
    expect(slugify("Sunita  Devi")).toBe("sunita-devi");
  });

  it("creates a zero-balance customer that the parser can still match", () => {
    const customer = makeCustomer({
      name: "Sunita Devi",
      locality: "Kothrud",
      phone: "9876543210",
    });
    expect(customer.id.startsWith("c-sunita-devi-")).toBe(true);
    expect(customer.initials).toBe("SD");
    expect(customer.phone).toBe("919876543210");
    expect(customer.nameHi).toBe("");
    expect(makeCustomer({ name: "सुनीता देवी" }).nameHi).toBe("सुनीता देवी");
  });
});
