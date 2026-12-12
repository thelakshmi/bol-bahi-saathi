import { describe, expect, it } from "vitest";

import { parseLocally } from "@/lib/parser";
import {
  RETRY_MESSAGE,
  amountQuestion,
  clarificationQuestion,
  describeReply,
  retryReply,
  silentRecordingReply,
  writeFailedReply,
} from "@/lib/replies";
import { createSeedLedger } from "@/lib/seed";

/** Spoken replies must follow the shop's chosen language, number for number. */

const ledger = createSeedLedger();
const ctx = { ledger };

describe("describeReply speaks the shop's language", () => {
  it("keeps the original Hinglish replies by default", () => {
    const intent = parseLocally("Kavita ne 200 jama", ctx);
    const reply = describeReply(intent, ctx);
    expect(reply).toContain("Kavita Sharma");
    expect(reply).toContain("200 rupaye");
    expect(reply).toContain("jama");
  });

  it("switches to English when asked", () => {
    const intent = parseLocally("Kavita ne 200 jama", { ...ctx, lang: "en" });
    const reply = describeReply(intent, { ...ctx, lang: "en" });
    expect(reply).toContain("Received 200 rupees from Kavita Sharma");
  });

  it("switches to Kannada when asked", () => {
    const intent = parseLocally("Kavita ne 200 jama", { ...ctx, lang: "kn" });
    const reply = describeReply(intent, { ...ctx, lang: "kn" });
    expect(reply).toContain("200 ರೂಪಾಯಿ");
    expect(reply).toContain("ಜಮ");
    expect(reply).toContain("ಬಾಕಿ");
  });

  it("answers a balance query in the shop's language", () => {
    const en = describeReply(parseLocally("Meena ka baki?", { ...ctx, lang: "en" }), {
      ...ctx,
      lang: "en",
    });
    expect(en).toContain("Meena Devi owes");
    expect(en).toContain("Ganesh Peth");

    const kn = describeReply(parseLocally("Meena ka baki?", { ...ctx, lang: "kn" }), {
      ...ctx,
      lang: "kn",
    });
    expect(kn).toContain("Meena Devi");
    expect(kn).toContain("ಬಾಕಿ");
  });

  it("speaks today's-udhaar totals per language", () => {
    const en = describeReply(parseLocally("Aaj kitna udhaar?", { ...ctx, lang: "en" }), {
      ...ctx,
      lang: "en",
    });
    expect(en).toContain("of udhaar went out today");
    const kn = describeReply(parseLocally("Aaj kitna udhaar?", { ...ctx, lang: "kn" }), {
      ...ctx,
      lang: "kn",
    });
    expect(kn).toContain("ಇಂದು");
    expect(kn).toContain("ಉಧಾರ");
  });
});

describe("clarifying questions follow the language too", () => {
  it("asks 'or' in English and 'ಅಥವಾ' in Kannada", () => {
    const en = parseLocally("Ramesh ko 340 udhaar", { ...ctx, lang: "en" });
    expect(en.status).toBe("NEEDS_CLARIFICATION");
    expect(en.question).toContain("Ramesh from Shivaji Nagar");
    expect(en.question).toContain(" or ");
    expect(en.question).toContain("Station Road");

    const kn = parseLocally("Ramesh ko 340 udhaar", { ...ctx, lang: "kn" });
    expect(kn.status).toBe("NEEDS_CLARIFICATION");
    expect(kn.question).toContain("ಅಥವಾ");
    expect(kn.question).toContain("Shivaji Nagar");
  });

  it("keeps the Hinglish 'ya' by default", () => {
    const intent = parseLocally("Ramesh ko 340 udhaar", ctx);
    expect(intent.question).toContain(" ya ");
    expect(intent.question).toContain("Shivaji Nagar wale Ramesh");
    expect(intent.question).toContain("Station Road wale Ramesh");
  });

  it("falls back to a generic question when no candidate record exists", () => {
    expect(clarificationQuestion([], [], "en")).toBe("Say your name and locality?");
  });

  it("asks for the amount in the right language", () => {
    const customer = { name: "Meena Devi" };
    expect(amountQuestion(customer, false, "en")).toBe("How much does Meena Devi owe?");
    expect(amountQuestion(customer, false, "hi")).toContain("kitne rupaye");
    expect(amountQuestion(customer, true, "kn")).toContain("ಜಮ");
    expect(amountQuestion(undefined, false, "en")).toContain("Customer");
  });
});

describe("failure replies", () => {
  it("keeps the exact retry sentence pinned by the older tests", () => {
    expect(RETRY_MESSAGE).toBe("Awaaz saaf nahi aayi, please amount phir se boliye.");
    expect(retryReply("hi")).toBe(RETRY_MESSAGE);
    expect(retryReply("en")).toContain("Couldn't hear clearly");
    expect(retryReply("kn")).toContain("ಸ್ಪಷ್ಟ");
  });

  it("localizes the silent-mic reply", () => {
    expect(silentRecordingReply("hi")).toContain("aawaaz nahi aayi");
    expect(silentRecordingReply("en")).toContain("No sound from the mic");
    expect(silentRecordingReply("kn")).toContain("ಮೈಕ್");
  });

  it("localizes the write-failure reply", () => {
    expect(writeFailedReply("hi")).toContain("dikkat");
    expect(writeFailedReply("en")).toContain("Couldn't write to the khata");
    expect(writeFailedReply("kn")).toContain("ಖಾತೆಯಲ್ಲಿ");
  });
});
