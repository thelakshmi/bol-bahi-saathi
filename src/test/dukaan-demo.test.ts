import { describe, expect, it } from "vitest";
import {
  answerQuestion,
  balanceForCustomer,
  createSeedData,
  dailySeries,
  extractAmount,
  outstandingTotal,
  parseCommand,
  totalsForDay,
} from "@/lib/dukaan-demo";

describe("Dukaan Saathi demo ledger", () => {
  it("corrects a pending amount without creating another customer match", () => {
    const { customers } = createSeedData();
    const draft = parseCommand("Ramesh ko 340 udhaar.", customers, false);
    expect(draft).toMatchObject({
      kind: "draft",
      amount: 340,
      type: "credit",
      customerIds: ["c-ramesh-p", "c-ramesh-g"],
    });
    const correction = parseCommand("Nahi, 430.", customers, true);
    expect(correction).toMatchObject({ kind: "correction", amount: 430 });
  });

  it("reads a spoken amount without digits", () => {
    expect(extractAmount("Suresh ko sau rupaye diye")).toBe(100);
    expect(extractAmount("Suresh ko pachas rupaye diye")).toBe(50);
  });

  it("does not split a grouped amount into its first digit", () => {
    expect(extractAmount("Meena ko 1,200 udhaar diya")).toBe(1200);
  });

  it("treats 'ne diye' as a payment and 'udhaar' as credit", () => {
    const { customers } = createSeedData();
    expect(parseCommand("Suresh ne 200 diye.", customers, false)).toMatchObject({
      kind: "draft",
      type: "payment",
      amount: 200,
      customerIds: ["c-suresh-y"],
    });
    expect(parseCommand("Meena ko 300 udhaar diya", customers, false)).toMatchObject({
      kind: "draft",
      type: "credit",
      customerIds: ["c-meena-d"],
    });
  });

  it("routes questions to a topic instead of saving them", () => {
    const { customers } = createSeedData();
    expect(parseCommand("Aaj kitna udhaar gaya?", customers, false)).toMatchObject({
      kind: "query",
      topic: "today_credit",
    });
    expect(parseCommand("Kitna collection hua?", customers, false)).toMatchObject({
      kind: "query",
      topic: "today_collection",
    });
    expect(parseCommand("Total baki kitna hai?", customers, false)).toMatchObject({
      kind: "query",
      topic: "outstanding",
    });
    expect(parseCommand("Meena ka baki kitna hai?", customers, false)).toMatchObject({
      kind: "query",
      topic: "customer_balance",
      customerId: "c-meena-d",
    });
  });

  it("never saves a phrase without a customer or an amount", () => {
    const { customers } = createSeedData();
    expect(parseCommand("Ramesh ko udhaar likh do", customers, false)).toMatchObject({
      kind: "unclear",
    });
  });

  it("calculates today's credit and collected payment from today's entries", () => {
    const data = createSeedData();
    const totals = totalsForDay(data.transactions);
    expect(totals).toEqual({ credit: 1790, payment: 1530 });
  });

  it("applies payments as balance reductions", () => {
    expect(
      balanceForCustomer(
        [
          {
            id: "credit",
            customerId: "r",
            amount: 430,
            type: "credit",
            note: "",
            createdAt: "2026-11-13T09:00:00.000Z",
            dayOffset: 0,
            timeLabel: "09:00",
          },
          {
            id: "payment",
            customerId: "r",
            amount: 200,
            type: "payment",
            note: "",
            createdAt: "2026-11-13T09:01:00.000Z",
            dayOffset: 0,
            timeLabel: "09:01",
          },
        ],
        "r",
      ),
    ).toBe(230);
  });

  it("keeps every seeded customer balance positive and totals consistent", () => {
    const data = createSeedData();
    const balances = data.customers.map((customer) =>
      balanceForCustomer(data.transactions, customer.id),
    );
    expect(balances.every((balance) => balance > 0)).toBe(true);
    expect(balances.reduce((total, balance) => total + balance, 0)).toBe(
      outstandingTotal(data.transactions),
    );
  });

  it("builds a seven day series that ends on today", () => {
    const data = createSeedData();
    const series = dailySeries(data.transactions, 7);
    const today = series.at(-1);
    expect(series).toHaveLength(7);
    expect(today?.label).toBe("Today");
    expect(today?.credit).toBe(1790);
    expect(today?.payment).toBe(1530);
  });

  it("answers a question with numbers from the ledger", () => {
    const data = createSeedData();
    const answer = answerQuestion("Aaj kitna udhaar gaya?", data);
    expect(answer).toContain("₹1,790");
    expect(answerQuestion("Meena ka baki kitna hai?", data)).toContain("Meena Devi");
  });
});
