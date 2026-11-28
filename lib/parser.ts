import { formatRupees, spokenRupees } from "@/lib/format";
import { extractAmounts, toLatin } from "@/lib/hindi";
import { balanceForCustomer, outstandingTotal, totalsForDay } from "@/lib/ledger";
import type { Customer, Ledger, ParsedIntent, QueryTopic, Transaction } from "@/lib/types";

/**
 * Deterministic intent parser.
 *
 * This is the fallback brain: it runs when `GROQ_API_KEY` is missing or the LLM
 * call fails, and it is what makes the app demo-able with zero keys. It handles
 * code-mixed Hindi/English, Devanagari transcripts, mid-sentence self-correction,
 * first-name collisions and low-confidence input.
 */

export type RecentTransaction = Pick<
  Transaction,
  "id" | "customerId" | "amount" | "type" | "createdAt"
>;

export type ParseContext = {
  ledger: Ledger;
  /** The entry just written, so "nahi, 430" can repair it. */
  recentTransaction?: RecentTransaction | null;
};

const CORRECTION_WORDS =
  /\b(nahi|nahin|galat|wrong|correct|corrected|change|changed|actually|matlab|rehne do|cancel|undo|sahi|uske bad|sorry|oops)\b/;
const QUESTION_WORDS =
  /\b(kitna|kitne|kitni|kya|kaise|kaisa|kaisi|batao|bata|bataiye|how much|how many|what is|show me|report|summary)\b/;
const PAYMENT_WORDS =
  /\b(jama|jamaa|diye|diya|diye diye|paid|payment|received|receive|collect|collection|wapas|bheja|bheje|kiya|mil gaye|mile|settle|settled|bhugtan)\b/;
const CREDIT_WORDS =
  /\b(udhaar|udhar|udaar|credit|likh do|likh dijiye|likh diye|likho|likhiye|de diya|de diye|de dena|dena|dene|liya|lena|lene|kharch|kharcha)\b/;
const BALANCE_WORDS = /\b(baki|baaki|balance|pending|owed|kitna hai|kitne ka)\b/;

const RECENCY_WINDOW_MS = 15 * 60 * 1000;

export const RETRY_MESSAGE = "Awaaz saaf nahi aayi, please amount phir se boliye.";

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

/** "Shivaji Nagar waale Ramesh ya Station Road waale Ramesh Kumar?" */
export function clarificationQuestion(candidates: string[], customers: Customer[]) {
  const picks = candidates
    .map((id) => customers.find((customer) => customer.id === id))
    .filter((customer): customer is Customer => Boolean(customer));
  if (!picks.length) return "Aapka naam aur locality boliye?";

  const firstNames = new Set(picks.map((customer) => customer.name.split(" ")[0]));
  if (firstNames.size === 1) {
    return `${picks
      .map((customer) => `${customer.locality} wale ${customer.name.split(" ")[0]}`)
      .join(" ya ")}?`;
  }
  return `Kaun ${picks.map((customer) => customer.name).join(" ya ")}?`;
}

function detectTopic(latin: string, hasCustomer: boolean): QueryTopic {
  if (hasCustomer && BALANCE_WORDS.test(latin)) return "customer_balance";
  if (/\b(customer|customers|log|gahak)\b/.test(latin)) return "customer_count";
  if (/\b(collection|collect|jama|mila|mil gaya|received|aaya)\b/.test(latin))
    return "today_collection";
  if (/\b(total|kul|poora|poore|sab|overall|baki|baaki|balance|outstanding)\b/.test(latin))
    return "outstanding";
  if (/\b(udhaar|udhar|udaar|credit|gaya|gayi)\b/.test(latin)) return "today_credit";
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

/** Short, natural Hinglish line Saathi says back. */
export function describeReply(intent: ParsedIntent, ctx: ParseContext): string {
  // A held question always speaks as the question itself, whatever the action.
  if (intent.status === "NEEDS_CLARIFICATION") {
    return intent.question ?? clarificationQuestion(intent.candidates ?? [], ctx.ledger.customers);
  }

  const customer = intent.customerId
    ? ctx.ledger.customers.find((item) => item.id === intent.customerId)
    : undefined;
  const balance = customer ? balanceForCustomer(ctx.ledger.transactions, customer.id) : 0;
  const totals = totalsForDay(ctx.ledger.transactions);

  switch (intent.action) {
    case "ADD_UDHAAR":
      return `${customer?.name ?? "Customer"} ke khate mein ${spokenRupees(intent.amount ?? 0)} udhaar likh diye. Kul baaki ${spokenRupees(balance)}.`;
    case "RECEIVE_PAYMENT":
      return `${customer?.name ?? "Customer"} se ${spokenRupees(intent.amount ?? 0)} jama ho gaye. Baki ab ${spokenRupees(balance)}.`;
    case "CORRECT_ENTRY":
      return `Theek hai, amount ${spokenRupees(intent.amount ?? 0)} kar di. ${customer?.name ?? "Khate"} ka kul baaki ${spokenRupees(balance)}.`;
    case "NEEDS_CLARIFICATION":
      return (
        intent.question ?? clarificationQuestion(intent.candidates ?? [], ctx.ledger.customers)
      );
    case "QUERY_SUMMARY": {
      if (intent.query === "customer_balance" && customer) {
        return balance > 0
          ? `${customer.name} ka baki ${formatRupees(balance)} hai — ${customer.locality} se lena hai.`
          : `${customer.name} ka khata saaf hai, koi baki nahi.`;
      }
      if (intent.query === "today_credit")
        return `Aaj ${formatRupees(totals.credit)} ka udhaar gaya hai.`;
      if (intent.query === "today_collection")
        return `Aaj ${formatRupees(totals.payment)} collection hua hai.`;
      if (intent.query === "customer_count") {
        const owing = ctx.ledger.customers.filter(
          (item) => balanceForCustomer(ctx.ledger.transactions, item.id) > 0,
        ).length;
        return `Khate mein ${ctx.ledger.customers.length} customer hain, ${owing} par abhi baki hai.`;
      }
      return `Aaj ${formatRupees(totals.credit)} udhaar gaya, ${formatRupees(totals.payment)} jama hua. Kul baki ${formatRupees(outstandingTotal(ctx.ledger.transactions))} rupaye hai.`;
    }
    default:
      return RETRY_MESSAGE;
  }
}

/** "Meena Devi ke kitne rupaye?" — asked when a customer is known but no amount. */
export function amountQuestion(customer: Customer | undefined, payment: boolean) {
  const who = customer?.name ?? "Customer";
  return payment ? `${who} ke kitne rupaye jama hue?` : `${who} ke kitne rupaye?`;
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
    intent.question = clarificationQuestion(intent.candidates ?? [], ctx.ledger.customers);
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
        question: amountQuestion(customer, payment),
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
