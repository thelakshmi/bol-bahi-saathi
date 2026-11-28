import { describe, expect, it } from "vitest";
import {
  clarificationQuestion,
  describeReply,
  finalizeIntent,
  parseLocally,
  type ParseContext,
} from "../lib/parser";
import { SEED_CUSTOMERS, createSeedLedger } from "../lib/seed";
import { toLatin } from "../lib/hindi";

const MEENA = "c-meena";
const RAMESH_PATIL = "c-ramesh-patil";
const RAMESH_KUMAR = "c-ramesh-kumar";
const KAVITA = "c-kavita";

const ctx: ParseContext = { ledger: createSeedLedger() };

function parse(text: string, context: ParseContext = ctx) {
  return parseLocally(text, context);
}

function freshRecent(overrides: Partial<ParseContext["recentTransaction"]> = {}) {
  return {
    id: "seed-1",
    customerId: RAMESH_PATIL,
    amount: 340,
    type: "credit" as const,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
    ...overrides,
  };
}

describe("parseLocally — ADD_UDHAAR", () => {
  it("reads a spoken Hinglish amount and keeps the locality unambiguous", () => {
    const intent = parse("Shivaji Nagar wale Ramesh ko 340 rupees udhaar do");

    expect(intent.action).toBe("ADD_UDHAAR");
    expect(intent.status).toBe("OK");
    expect(intent.amount).toBe(340);
    expect(intent.customerId).toBe(RAMESH_PATIL);
    expect(intent.badge).toBe("Udhaar ₹340");
    expect(describeReply(intent, ctx)).toContain("340 rupaye");
  });

  it("handles a Devanagari transcript end to end", () => {
    const intent = parse("मीना को दो सौ रुपये का उधार दो");

    expect(intent.action).toBe("ADD_UDHAAR");
    expect(intent.status).toBe("OK");
    expect(intent.amount).toBe(200);
    expect(intent.customerId).toBe(MEENA);
    expect(toLatin("मीना")).toBe("mina");
  });

  it("asks for the amount when none was spoken", () => {
    const intent = parse("Meena Devi ko udhaar do");

    expect(intent.action).toBe("ADD_UDHAAR");
    expect(intent.amount).toBeNull();
    expect(intent.question ?? describeReply(intent, ctx)).toMatch(/kitne rupaye|kitne rupay/i);
  });

  it("asks which Ramesh when the locality is missing", () => {
    const intent = parse("Ramesh ko 340 udhaar do");

    expect(intent.action).toBe("NEEDS_CLARIFICATION");
    expect(intent.status).toBe("NEEDS_CLARIFICATION");
    expect(intent.amount).toBe(340);
    expect(intent.customerId).toBeNull();
    expect(intent.candidates?.sort()).toEqual([RAMESH_KUMAR, RAMESH_PATIL].sort());
    expect(intent.question).toContain("Shivaji Nagar");
    expect(intent.question).toContain("Station Road");
    expect(intent.badge).toBe("Needs Clarification");
  });

  it("answers a bare name with the balance question instead of a guess", () => {
    const intent = parse("Meena ka baki kitna hai?");

    expect(intent.action).toBe("QUERY_SUMMARY");
    expect(intent.query).toBe("customer_balance");
    expect(intent.customerId).toBe(MEENA);
    expect(describeReply(intent, ctx)).toContain("Meena Devi");
  });
});

describe("parseLocally — disambiguation answers", () => {
  it("resolves the locality answer to the right Ramesh", () => {
    const intent = parse("Station Road waale Ramesh ko 560 udhaar do");

    expect(intent.action).toBe("ADD_UDHAAR");
    expect(intent.status).toBe("OK");
    expect(intent.customerId).toBe(RAMESH_KUMAR);
    expect(intent.amount).toBe(560);
  });
});

describe("parseLocally — mid-sentence correction", () => {
  it("keeps the last spoken amount when the speaker retracts", () => {
    const intent = parse("Ramesh Patil ko 340 nahi 430 udhaar do");

    expect(intent.action).toBe("ADD_UDHAAR");
    expect(intent.status).toBe("OK");
    expect(intent.amount).toBe(430);
    expect(intent.correctedFrom).toBe(340);
    expect(intent.badge).toBe("Self-Corrected → ₹430");
  });

  it("self-corrects on 'sorry' too", () => {
    const intent = parse("Kavita ko 150 sorry 500 jama kiye");

    expect(intent.action).toBe("RECEIVE_PAYMENT");
    expect(intent.status).toBe("OK");
    expect(intent.amount).toBe(500);
    expect(intent.correctedFrom).toBe(150);
    expect(intent.customerId).toBe(KAVITA);
    expect(intent.badge).toBe("Self-Corrected → ₹500");
  });

  it("asks again when the retracted utterance also hid two Rameshs", () => {
    const intent = parse("Ramesh ko 340 nahi 430 udhaar do");

    expect(intent.action).toBe("NEEDS_CLARIFICATION");
    expect(intent.amount).toBe(430);
    expect(intent.correctedFrom).toBe(340);
    expect(intent.candidates).toHaveLength(2);
  });
});

describe("parseLocally — RECEIVE_PAYMENT", () => {
  it("detects settlement phrasing", () => {
    const intent = parse("Kavita ne 200 jama kiye");

    expect(intent.action).toBe("RECEIVE_PAYMENT");
    expect(intent.status).toBe("OK");
    expect(intent.amount).toBe(200);
    expect(intent.customerId).toBe(KAVITA);
    expect(intent.badge).toBe("Jama ₹200");
    expect(describeReply(intent, ctx)).toContain("jama ho gaye");
  });
});

describe("parseLocally — QUERY_SUMMARY", () => {
  it("answers how much udhaar went out today", () => {
    const intent = parse("Aaj kitna udhaar gaya?");

    expect(intent.action).toBe("QUERY_SUMMARY");
    expect(intent.status).toBe("OK");
    expect(intent.query).toBe("today_credit");
    expect(describeReply(intent, ctx)).toContain("udhaar gaya");
  });
});

describe("parseLocally — CORRECT_ENTRY", () => {
  it("repairs the entry just written on a bare retraction", () => {
    const intent = parse("nahi, 430", {
      ledger: ctx.ledger,
      recentTransaction: freshRecent(),
    });

    expect(intent.action).toBe("CORRECT_ENTRY");
    expect(intent.status).toBe("OK");
    expect(intent.customerId).toBe(RAMESH_PATIL);
    expect(intent.amount).toBe(430);
    expect(intent.correctedFrom).toBe(340);
    expect(intent.badge).toBe("Corrected ₹340 → ₹430");
  });

  it("refuses to guess when there is no recent transaction to repair", () => {
    const intent = parse("nahi, 430");

    expect(intent.action).toBe("RETRY");
    expect(intent.badge).toBe("Low Confidence");
  });

  it("ignores a stale entry instead of rewriting a day-old row", () => {
    const intent = parse("nahi, 430", {
      ledger: ctx.ledger,
      recentTransaction: freshRecent({
        createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      }),
    });

    expect(intent.action).not.toBe("CORRECT_ENTRY");
  });
});

describe("parseLocally — RETRY", () => {
  it("asks for a repeat on gibberish", () => {
    const intent = parse("xyzzy flurble");

    expect(intent.action).toBe("RETRY");
    expect(intent.status).toBe("RETRY");
    expect(intent.badge).toBe("Low Confidence");
    expect(finalizeIntent(intent, ctx).question).toBeNull();
    expect(describeReply(intent, ctx)).toBe("Awaaz saaf nahi aayi, please amount phir se boliye.");
  });

  it("rejects an empty transcript", () => {
    const intent = parse("   ");

    expect(intent.action).toBe("RETRY");
    expect(intent.amount).toBeNull();
  });
});

describe("clarificationQuestion", () => {
  it("never returns an empty question", () => {
    expect(clarificationQuestion([], [])).toBe("Aapka naam aur locality boliye?");
  });

  it("names both localities for the two Rameshs", () => {
    const question = clarificationQuestion([RAMESH_PATIL, RAMESH_KUMAR], SEED_CUSTOMERS);

    expect(question).toContain("Shivaji Nagar");
    expect(question).toContain("Station Road");
    expect(question).toContain(" ya ");
  });
});
