import { describe, expect, it } from "vitest";

import { extractAmounts, toLatin } from "@/lib/hindi";
import { hasKannada } from "@/lib/kannada";
import { parseLocally } from "@/lib/parser";
import { createSeedLedger } from "@/lib/seed";

/** Kannada script + Kanglish (Kannada typed in Latin) for the zero-key parser. */

describe("toLatin (Kannada → Latin)", () => {
  it("detects Kannada script", () => {
    expect(hasKannada("ಕವಿತಾ")).toBe(true);
    expect(hasKannada("Kavita")).toBe(false);
  });

  it("transliterates names phonetically", () => {
    expect(toLatin("ಕವಿತಾ")).toBe("kavita");
    expect(toLatin("ರಮೇಶ್")).toBe("ramesh");
    expect(toLatin("ಸುರೇಶ್")).toBe("suresh");
  });

  it("keeps the dative suffix so a name still prefixes-match", () => {
    // "ರಮೇಶ್ಗೆ" = "rameshge" — must still start with the customer's name.
    expect(toLatin("ರಮೇಶ್ಗೆ")).toBe("rameshge");
    expect(toLatin("ರಮೇಶ್ಗೆ").startsWith("ramesh")).toBe(true);
  });

  it("maps whole-word lexicon entries to the canonical Latin tokens", () => {
    expect(toLatin("ಉಧಾರ")).toBe("udhaar");
    expect(toLatin("ಬಾಕಿ")).toBe("baaki");
    expect(toLatin("ಜಮ")).toBe("jama");
    expect(toLatin("ಎಷ್ಟು")).toBe("eshtu");
  });

  it("converts Kannada digits", () => {
    expect(toLatin("೩೪೦")).toBe("340");
    expect(toLatin("₹೨೦೦")).toBe("₹200");
  });

  it("leaves Latin text untouched", () => {
    expect(toLatin("Kavita ne 200 jama")).toBe("Kavita ne 200 jama");
  });
});

describe("extractAmounts (Kannada + Kanglish)", () => {
  it("reads Kannada numerals", () => {
    expect(extractAmounts("೩೪೦")).toEqual([340]);
  });

  it("reads Kannada number words through the lexicon", () => {
    expect(extractAmounts("ಇಪ್ಪತ್ತು ರೂಪಾಯಿ")).toEqual([20]);
    expect(extractAmounts("ನೂರು")).toEqual([100]);
    expect(extractAmounts("ಎರಡು ಸಾವಿರ")).toEqual([2000]);
  });

  it("reads Kanglish number words typed in Latin script", () => {
    expect(extractAmounts("mooru savira")).toEqual([3000]);
    expect(extractAmounts("nuru")).toEqual([100]);
  });
});

describe("parseLocally with Kannada input", () => {
  const ledger = createSeedLedger();

  it("writes udhaar for a Kannada-script customer phrase", () => {
    const intent = parseLocally("ಕವಿತಾ ೫೦೦ ಉಧಾರ", { ledger });
    expect(intent.action).toBe("ADD_UDHAAR");
    expect(intent.amount).toBe(500);
    expect(intent.customerId).toBe("c-kavita");
    expect(intent.status).toBe("OK");
  });

  it("records a payment in Kannada", () => {
    const intent = parseLocally("ಕವಿತಾ ೨೦೦ ಜಮ", { ledger });
    expect(intent.action).toBe("RECEIVE_PAYMENT");
    expect(intent.amount).toBe(200);
    expect(intent.customerId).toBe("c-kavita");
  });

  it("answers a Kannada balance question", () => {
    const intent = parseLocally("ಸುರೇಶ್ ಬಾಕಿ?", { ledger });
    expect(intent.action).toBe("QUERY_SUMMARY");
    expect(intent.query).toBe("customer_balance");
    expect(intent.customerId).toBe("c-suresh");
  });

  it("answers a Kannada today's-udhaar question", () => {
    const intent = parseLocally("ಇಂದು ಎಷ್ಟು ಉಧಾರ?", { ledger });
    expect(intent.action).toBe("QUERY_SUMMARY");
    expect(intent.query).toBe("today_credit");
  });

  it("asks which Ramesh when two share the name", () => {
    const intent = parseLocally("ರಮೇಶ್ಗೆ ೩೪೦ ಉಧಾರ", { ledger });
    expect(intent.status).toBe("NEEDS_CLARIFICATION");
    expect(intent.candidates).toEqual(expect.arrayContaining(["c-ramesh-patil", "c-ramesh-kumar"]));
  });

  it("handles Kanglish (Kannada words in Latin script)", () => {
    const intent = parseLocally("kavita baki?", { ledger });
    expect(intent.action).toBe("QUERY_SUMMARY");
    expect(intent.query).toBe("customer_balance");
    expect(intent.customerId).toBe("c-kavita");
  });
});
