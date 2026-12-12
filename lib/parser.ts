import { formatRupees } from "@/lib/format";
import { extractAmounts, toLatin } from "@/lib/hindi";
import { amountQuestion, clarificationQuestion, describeReply, RETRY_MESSAGE } from "@/lib/replies";
import type { Lang } from "@/lib/i18n";
import type { Customer, Ledger, ParsedIntent, QueryTopic, Transaction } from "@/lib/types";

/**
 * Deterministic intent parser.
 *
 * This is the fallback brain: it runs when `GROQ_API_KEY` is missing or the LLM
 * call fails, and it is what makes the app demo-able with zero keys. It handles
 * code-mixed Hindi/English/Kannada (Latin, Devanagari and Kannada script),
 * mid-sentence self-correction, first-name collisions and low-confidence input.
 *
 * Replies live in `lib/replies.ts`; the functions below are re-exported so the
 * original import sites keep working.
 */

export { amountQuestion, clarificationQuestion, describeReply, RETRY_MESSAGE };

export type RecentTransaction = Pick<
  Transaction,
  "id" | "customerId" | "amount" | "type" | "createdAt"
>;

export type ParseContext = {
  ledger: Ledger;
  /** The entry just written, so "nahi, 430" can repair it. */
  recentTransaction?: RecentTransaction | null;
  /** Shop language — decides which language the clarifying question speaks. */
  lang?: Lang;
};

const CORRECTION_WORDS =
  /\b(nahi|nahin|galat|wrong|correct|corrected|change|changed|actually|matlab|rehne do|cancel|undo|sahi|uske bad|sorry|oops|tappu|thappu|sari|raddu|badlaayisu)\b|ತಪ್ಪು|ಸರಿ|ರದ್ದು|ಬದಲಾಯಿಸು/u;
const QUESTION_WORDS =
  /\b(kitna|kitne|kitni|kya|kaise|kaisa|kaisi|batao|bata|bataiye|how much|how many|what is|show me|report|summary|eshtu|estu|eshtide|yaavudu|yavudu|hege)\b|ಎಷ್ಟು|ಯಾವುದು|ಹೇಗೆ/u;
const PAYMENT_WORDS =
  /\b(jama|jamaa|diye|diya|diye diye|paid|payment|received|receive|collect|collection|wapas|bheja|bheje|kiya|mil gaye|mile|settle|settled|bhugtan|paavati|sangraha)\b|ಜಮ|ಪಾವತಿ|ಸಂಗ್ರಹ/u;
const CREDIT_WORDS =
  /\b(udhaar|udhar|udaar|credit|likh do|likh dijiye|likh diye|likho|likhiye|de diya|de diye|de dena|dena|dene|liya|lena|lene|kharch|kharcha|saala|saalu)\b|ಉಧಾರ|ಸಾಲ/u;
const BALANCE_WORDS = /\b(baki|baaki|balance|pending|owed|kitna hai|kitne ka|sheesha)\b|ಬಾಕಿ|ಶೇಷ/u;

const RECENCY_WINDOW_MS = 15 * 60 * 1000;

function words(text: string) {
  return toLatin(text.toLowerCase())
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function wordMatches(word: string, spoken: Set<string>) {
  for (const candidate of spoken) {
    if (candidate === word) return true;
    if (word.length >= 4 && candidate.startsWith(word)) return true;
    if (candidate.length >= 4 && word.startsWith(candidate)) return true;
  }
  return false;
}

export type CustomerScore = { id: string; score: number };

/**
 * Score every customer against the utterance.
 *
 * A locality hit ("Shivaji Nagar") plus a first-name hit must beat a bare
 * first-name hit, otherwise "Shivaji Nagar waale Ramesh" would still collide
 * with the Ramesh on Station Road.
 */
export function scoreCustomers(text: string, customers: Customer[]): CustomerScore[] {
  const spoken = new Set(words(toLatin(text.toLowerCase())));
  const raw = text.toLowerCase();

  return customers
    .map((customer) => {
      const nameTokens = customer.name.toLowerCase().split(/\s+/);
      const localityTokens = customer.locality.toLowerCase().split(/\s+/);
      let score = 0;

      if (nameTokens[0] && wordMatches(nameTokens[0], spoken)) score += 3;
      for (const token of nameTokens.slice(1)) if (wordMatches(token, spoken)) score += 4;
      for (const token of localityTokens) {
        if (token.length >= 3 && wordMatches(token, spoken)) score += 2;
      }

      // Devanagari transcripts: match the stored Hindi name and locality outright.
      for (const part of `${customer.nameHi} ${customer.localityHi}`.split(/\s+/)) {
        if (part.length >= 3 && raw.includes(part.toLowerCase())) score += 4;
      }

      // Names the shopkeeper typed in Kannada (or Devanagari) script directly:
      // the Latin transliteration of the utterance can't match them, but the
      // raw utterance contains the script verbatim.
      for (const part of `${customer.name} ${customer.locality}`.split(/\s+/)) {
        if (
          part.length >= 3 &&
          /[\u0900-\u097F\u0C80-\u0CFF]/.test(part) &&
          raw.includes(part.toLowerCase())
        )
          score += 4;
      }

      return { id: customer.id, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Unique winner, or the shortlist Saathi must ask about. */
export function pickCustomer(text: string, customers: Customer[]) {
  const ranked = scoreCustomers(text, customers);
  if (!ranked.length) return { id: null as string | null, candidates: [] as string[] };

  const top = ranked[0] as CustomerScore;
  const runnerUp = ranked[1];
  const tied = runnerUp && top.score === runnerUp.score;
  const weak = ranked.length > 1 && top.score < 3;
  if (tied || weak) return { id: null as string | null, candidates: ranked.map((row) => row.id) };
  return { id: top.id, candidates: [] as string[] };
}

function detectTopic(latin: string, hasCustomer: boolean): QueryTopic {
  if (hasCustomer && BALANCE_WORDS.test(latin)) return "customer_balance";
  if (/\b(customer|customers|log|gahak|grahaka)\b|ಗ್ರಾಹಕ/u.test(latin)) return "customer_count";
  if (/\b(collection|collect|jama|mila|mil gaya|received|aaya|sangraha)\b|ಸಂಗ್ರಹ/u.test(latin))
    return "today_collection";
  if (
    /\b(total|kul|poora|poore|sab|overall|baki|baaki|balance|outstanding|ottu)\b|ಒಟ್ಟು|ಬಾಕಿ/u.test(
      latin,
    )
  )
    return "outstanding";
  if (/\b(udhaar|udhar|udaar|credit|gaya|gayi|saala)\b|ಉಧಾರ|ಸಾಲ/u.test(latin))
    return "today_credit";
  return "overview";
}

function badgeFor(action: ParsedIntent["action"], amount: number, correctedFrom: number | null) {
  switch (action) {
    case "ADD_UDHAAR":
      return correctedFrom
        ? `Self-Corrected → ${formatRupees(amount)}`
        : `Udhaar ${formatRupees(amount)}`;
    case "RECEIVE_PAYMENT":
      return correctedFrom
        ? `Self-Corrected → ${formatRupees(amount)}`
        : `Jama ${formatRupees(amount)}`;
    case "CORRECT_ENTRY":
      return `Corrected ${formatRupees(correctedFrom ?? 0)} → ${formatRupees(amount)}`;
    case "QUERY_SUMMARY":
      return "Summary";
    case "NEEDS_CLARIFICATION":
      return "Needs Clarification";
    default:
      return "Low Confidence";
  }
}

/** Fills in the badge (and the clarifying question) that every path needs. */
export function finalizeIntent(
  partial: Omit<ParsedIntent, "badge" | "question"> & { question?: string | null },
  ctx: ParseContext,
): ParsedIntent {
  const amount = partial.amount ?? null;
  const correctedFrom = partial.correctedFrom ?? null;
  const status = partial.status;
  const intent: ParsedIntent = {
    ...partial,
    amount,
    customerId: partial.customerId ?? null,
    correctedFrom,
    query: partial.query ?? null,
    candidates: partial.candidates ?? [],
    question: partial.question ?? null,
    badge:
      status === "NEEDS_CLARIFICATION" && partial.action !== "NEEDS_CLARIFICATION"
        ? "Needs Clarification"
        : badgeFor(partial.action, amount ?? 0, correctedFrom),
  };
  if (intent.action === "NEEDS_CLARIFICATION" && !intent.question) {
    intent.question = clarificationQuestion(
      intent.candidates ?? [],
      ctx.ledger.customers,
      ctx.lang,
    );
  }
  return intent;
}

function isPayment(latin: string) {
  return PAYMENT_WORDS.test(latin) && !CREDIT_WORDS.test(latin);
}

/** The zero-key brain: everything from one line of code-mixed speech. */
export function parseLocally(text: string, ctx: ParseContext): ParsedIntent {
  const trimmed = text.trim();
  if (!trimmed) return finalizeIntent({ action: "RETRY", status: "RETRY" }, ctx);

  const latin = toLatin(trimmed.toLowerCase());
  const amounts = extractAmounts(trimmed);
  const { id: customerId, candidates } = pickCustomer(trimmed, ctx.ledger.customers);
  const recent = ctx.recentTransaction ?? null;
  const recentIsFresh = recent
    ? Date.now() - new Date(recent.createdAt).getTime() < RECENCY_WINDOW_MS
    : false;
  const corrected = CORRECTION_WORDS.test(latin);

  /* 1. "Ramesh ke 340 likh do... nahi, 430" — one utterance, two amounts. */
  if (corrected && amounts.length >= 2) {
    const amount = amounts[amounts.length - 1] as number;
    const correctedFrom = amounts[amounts.length - 2] as number;
    if (candidates.length > 1) {
      return finalizeIntent(
        {
          action: "NEEDS_CLARIFICATION",
          status: "NEEDS_CLARIFICATION",
          candidates,
          amount,
          correctedFrom,
        },
        ctx,
      );
    }
    if (customerId) {
      return finalizeIntent(
        {
          action: isPayment(latin) ? "RECEIVE_PAYMENT" : "ADD_UDHAAR",
          status: "OK",
          customerId,
          amount,
          correctedFrom,
        },
        ctx,
      );
    }
    return finalizeIntent({ action: "RETRY", status: "RETRY", amount }, ctx);
  }

  /* 2. "nahi, 430" — repair the entry we just wrote. */
  if (corrected && amounts.length === 1) {
    const amount = amounts[0] as number;
    if (recentIsFresh && recent && (!customerId || customerId === recent.customerId)) {
      return finalizeIntent(
        {
          action: "CORRECT_ENTRY",
          status: "OK",
          customerId: recent.customerId,
          amount,
          correctedFrom: recent.amount,
        },
        ctx,
      );
    }
    if (customerId) {
      return finalizeIntent(
        {
          action: isPayment(latin) ? "RECEIVE_PAYMENT" : "ADD_UDHAAR",
          status: "OK",
          customerId,
          amount,
        },
        ctx,
      );
    }
    if (candidates.length > 1) {
      return finalizeIntent(
        { action: "NEEDS_CLARIFICATION", status: "NEEDS_CLARIFICATION", candidates, amount },
        ctx,
      );
    }
    return finalizeIntent({ action: "RETRY", status: "RETRY" }, ctx);
  }

  /* 3. Questions: "Aaj kitna udhaar gaya?", "Meena ka baki kitna hai?" */
  if (QUESTION_WORDS.test(latin)) {
    return finalizeIntent(
      {
        action: "QUERY_SUMMARY",
        status: "OK",
        customerId,
        query: detectTopic(latin, Boolean(customerId)),
      },
      ctx,
    );
  }

  /* 4. An amount with a name — or too many names to be sure. */
  if (amounts.length && !corrected) {
    const amount = amounts[amounts.length - 1] as number;
    if (!customerId) {
      return finalizeIntent(
        {
          action: "NEEDS_CLARIFICATION",
          status: "NEEDS_CLARIFICATION",
          candidates,
          amount,
        },
        ctx,
      );
    }
    return finalizeIntent(
      {
        action: isPayment(latin) ? "RECEIVE_PAYMENT" : "ADD_UDHAAR",
        status: "OK",
        customerId,
        amount,
      },
      ctx,
    );
  }

  /* 5. A name on its own: balance question, or hold it and ask for the amount. */
  if (customerId && BALANCE_WORDS.test(latin)) {
    return finalizeIntent(
      { action: "QUERY_SUMMARY", status: "OK", customerId, query: "customer_balance" },
      ctx,
    );
  }
  if (customerId) {
    // "Meena Devi ko udhaar do" (or the answer to an earlier question) — the
    // customer is known, so hold it and ask for the number.
    const customer = ctx.ledger.customers.find((item) => item.id === customerId);
    const payment = isPayment(latin);
    return finalizeIntent(
      {
        action: payment ? "RECEIVE_PAYMENT" : "ADD_UDHAAR",
        status: "NEEDS_CLARIFICATION",
        customerId,
        question: amountQuestion(customer, payment, ctx.lang),
      },
      ctx,
    );
  }
  if (candidates.length > 1) {
    return finalizeIntent(
      { action: "NEEDS_CLARIFICATION", status: "NEEDS_CLARIFICATION", candidates },
      ctx,
    );
  }

  /* 6. Gibberish, empty, or no money words at all. */
  return finalizeIntent({ action: "RETRY", status: "RETRY" }, ctx);
}
