import { describe, expect, it } from "vitest";
import {
  balanceForCustomer,
  createSeedData,
  parseCommand,
  totalsForDay,
} from "@/lib/dukaan-demo";

describe("Dukaan Saathi demo ledger", () => {
  it("corrects a pending amount without creating another customer match", () => {
    const { customers } = createSeedData();
    const draft = parseCommand("Ramesh ko 340 udhaar.", customers, false);
    expect(draft).toMatchObject({ kind: "draft", amount: 340, type: "credit", customerIds: ["c-ramesh-p", "c-ramesh-g"] });
    const correction = parseCommand("Nahi, 430.", customers, true);
    expect(correction).toMatchObject({ kind: "correction", amount: 430 });
  });

  it("calculates today's credit and collected payment from today's entries", () => {
    const data = createSeedData();
    const totals = totalsForDay(data.transactions);
    expect(totals).toEqual({ credit: 1070, payment: 1100 });
  });

  it("applies payments as balance reductions", () => {
    expect(balanceForCustomer([
      { id: "credit", customerId: "r", amount: 430, type: "credit", note: "", createdAt: "2026-11-13T09:00:00.000Z" },
      { id: "payment", customerId: "r", amount: 200, type: "payment", note: "", createdAt: "2026-11-13T09:01:00.000Z" },
    ], "r")).toBe(230);
  });
});