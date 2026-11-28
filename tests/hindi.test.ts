import { describe, expect, it } from "vitest";

import { extractAmounts, toLatin } from "@/lib/hindi";

describe("toLatin (Devanagari → Latin)", () => {
  it("transliterates names with a usable prefix", () => {
    expect(toLatin("रमेश")).toBe("ramesha");
    expect(toLatin("पाटील")).toBe("patila");
  });

  it("uses the lexicon for money, numbers and loanwords", () => {
    expect(toLatin("तीन सौ चालीस")).toBe("teen sau chalis");
    expect(toLatin("उधार")).toBe("udhaar");
    expect(toLatin("जमा")).toBe("jama");
    expect(toLatin("स्टेशन रोड")).toBe("station road");
  });

  it("converts Devanagari digits", () => {
    expect(toLatin("₹४३०")).toBe("₹430");
  });

  it("leaves Latin alone", () => {
    expect(toLatin("Ramesh ko 340 udhaar")).toBe("Ramesh ko 340 udhaar");
  });
});

describe("extractAmounts", () => {
  it("adds up spoken Hindi hundreds", () => {
    expect(extractAmounts("teen sau chaalis")).toEqual([340]);
  });

  it("reads grouped digits", () => {
    expect(extractAmounts("Ramesh ke 1,200 udhaar")).toEqual([1200]);
  });

  it("reads Devanagari number words", () => {
    expect(extractAmounts("के तीन सौ चालीस")).toEqual([340]);
  });

  it("keeps every amount in order so corrections can be detected", () => {
    expect(extractAmounts("340 ... nahi, 430")).toEqual([340, 430]);
  });

  it("ignores a bare 'do' that is not money", () => {
    expect(extractAmounts("Ramesh ke 340 likh do")).toEqual([340]);
  });

  it("still reads 'do' next to a currency word", () => {
    expect(extractAmounts("do rupaye")).toEqual([2]);
  });

  it("reads compound lakhs", () => {
    expect(extractAmounts("do hazaar sau")).toEqual([2100]);
  });
});
