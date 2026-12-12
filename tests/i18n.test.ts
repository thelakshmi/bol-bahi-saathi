import { describe, expect, it } from "vitest";

import { DEFAULT_LANG, LANGS, SAMPLE_PHRASES, t } from "@/lib/i18n";
import { parseLocally } from "@/lib/parser";
import { createSeedLedger } from "@/lib/seed";

/**
 * Every string must exist in every language — `hi` and `kn` are typed as
 * `Record<keyof en, string>`, so a missing translation fails `tsc`. These
 * tests guard the runtime behaviour: interpolation, distinctness, fallback.
 */
describe("i18n dictionaries", () => {
  it("exposes exactly the three supported languages", () => {
    expect([...LANGS]).toEqual(["en", "hi", "kn"]);
    expect(DEFAULT_LANG).toBe("hi");
  });

  it("has a sample-phrase row of four for every language", () => {
    for (const lang of LANGS) {
      expect(SAMPLE_PHRASES[lang]).toHaveLength(4);
      expect(SAMPLE_PHRASES[lang].every((phrase) => phrase.trim().length > 0)).toBe(true);
    }
  });

  it("interpolates {placeholders} and leaves unknown ones alone", () => {
    expect(t("en", "app.khataSub", { amount: "₹1,490", with: 3, total: 6 })).toBe(
      "₹1,490 due · 3 of 6 people",
    );
    expect(t("en", "app.customerOpened", { name: "Meena" })).toBe("Meena's khata is open.");
    expect(t("en", "tr.matches", { n: 2 })).toBe("2 matches");
    // Unknown placeholder stays visible instead of silently vanishing.
    expect(t("en", "app.customerOpened", {})).toContain("{name}");
  });

  it("translates the same key differently across languages", () => {
    const values = LANGS.map((lang) => t(lang, "app.loading"));
    expect(new Set(values).size).toBe(3);
    expect(t("kn", "app.loading")).toContain("ಖಾತೆ");
    expect(t("hi", "app.loading")).toContain("खाता");
  });

  it("falls back to English for an unknown language value", () => {
    // A corrupt localStorage value is guarded by isLang, but t() must not throw.
    expect(t("xx" as never, "common.undo")).toBe(t("en", "common.undo"));
  });
});

describe("sample phrases reach the zero-key parser", () => {
  const ledger = createSeedLedger();

  it("never hits RETRY — every phrase understands a decision", () => {
    for (const lang of LANGS) {
      for (const phrase of SAMPLE_PHRASES[lang]) {
        const intent = parseLocally(phrase, { ledger, lang });
        expect(intent.status, `${lang}: ${phrase}`).not.toBe("RETRY");
      }
    }
  });

  it("writes the amount it says in Kannada script", () => {
    const intent = parseLocally(SAMPLE_PHRASES.kn[0] as string, { ledger, lang: "kn" });
    expect(intent.status).toBe("NEEDS_CLARIFICATION"); // two Rameshs, by design
    expect(intent.amount).toBe(340);
  });

  it("answers the balance sample with a customer", () => {
    const intent = parseLocally(SAMPLE_PHRASES.en[3] as string, { ledger, lang: "en" });
    expect(intent.action).toBe("QUERY_SUMMARY");
    expect(intent.query).toBe("customer_balance");
  });
});
