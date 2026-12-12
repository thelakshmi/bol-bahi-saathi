/**
 * Spoken replies — the natural-language half of every turn.
 *
 * One template table per language (English, Hinglish/Hindi, Kannada), filled
 * with the same numbers the badges show. The Hinglish table is exactly the
 * copy the app shipped with, so `lang` defaulting to `hi` keeps every existing
 * reply — and every test that asserts one — unchanged.
 *
 * Kept out of `lib/parser.ts` so the parser stays about *deciding* and this
 * file stays about *saying*.
 */

import { DEFAULT_LANG, t, type Lang } from "@/lib/i18n";
import { formatRupees, spokenRupees } from "@/lib/format";
import { balanceForCustomer, outstandingTotal, totalsForDay } from "@/lib/ledger";
import type { Ledger, ParsedIntent } from "@/lib/types";

type Templates = {
  credit: string;
  payment: string;
  correct: string;
  balanceDue: string;
  balanceClear: string;
  todayCredit: string;
  todayCollection: string;
  customerCount: string;
  overview: string;
  retry: string;
  unnamed: string;
  /** "{locality} wale {first}" / "{first} from {locality}" */
  sameFirst: string;
  sameFirstJoin: string;
  who: string;
  amountDue: string;
  amountPaid: string;
};

const TEMPLATES: Record<Lang, Templates> = {
  hi: {
    credit: "{name} ke khate mein {amount} udhaar likh diye. Kul baaki {balance}.",
    payment: "{name} se {amount} jama ho gaye. Baki ab {balance}.",
    correct: "Theek hai, amount {amount} kar di. {name} ka kul baaki {balance}.",
    balanceDue: "{name} ka baki {amount} hai — {locality} se lena hai.",
    balanceClear: "{name} ka khata saaf hai, koi baki nahi.",
    todayCredit: "Aaj {amount} ka udhaar gaya hai.",
    todayCollection: "Aaj {amount} collection hua hai.",
    customerCount: "Khate mein {total} customer hain, {owing} par abhi baki hai.",
    overview: "Aaj {credit} udhaar gaya, {payment} jama hua. Kul baki {outstanding} rupaye hai.",
    retry: "Awaaz saaf nahi aayi, please amount phir se boliye.",
    unnamed: "Aapka naam aur locality boliye?",
    sameFirst: "{locality} wale {first}",
    sameFirstJoin: " ya ",
    who: "Kaun {names}?",
    amountDue: "{name} ke kitne rupaye?",
    amountPaid: "{name} ke kitne rupaye jama hue?",
  },
  en: {
    credit: "Wrote {amount} udhaar for {name}. Total due {balance}.",
    payment: "Received {amount} from {name}. Balance now {balance}.",
    correct: "Done — amount changed to {amount}. {name}'s total due {balance}.",
    balanceDue: "{name} owes {amount} — from {locality}.",
    balanceClear: "{name}'s khata is clear, nothing due.",
    todayCredit: "{amount} of udhaar went out today.",
    todayCollection: "{amount} collected today.",
    customerCount: "{total} customers in the khata, {owing} still owe.",
    overview: "Today {credit} udhaar out, {payment} collected. Total due {outstanding}.",
    retry: "Couldn't hear clearly — please say the amount again.",
    unnamed: "Say your name and locality?",
    sameFirst: "{first} from {locality}",
    sameFirstJoin: " or ",
    who: "Which one — {names}?",
    amountDue: "How much does {name} owe?",
    amountPaid: "How much did {name} pay?",
  },
  kn: {
    credit: "{name} ಖಾತೆಗೆ {amount} ಉಧಾರ ಬರೆದಿದ್ದೇನೆ. ಒಟ್ಟು ಬಾಕಿ {balance}.",
    payment: "{name} ಅವರಿಂದ {amount} ಜಮ ಆಯಿತು. ಈಗ ಬಾಕಿ {balance}.",
    correct: "ಸರಿ, ಮೊತ್ತವನ್ನು {amount} ಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ. {name} ಅವರ ಒಟ್ಟು ಬಾಕಿ {balance}.",
    balanceDue: "{name} ಅವರಿಗೆ {amount} ಬಾಕಿ ಇದೆ — {locality} ಇಂದ.",
    balanceClear: "{name} ಅವರ ಖಾತೆ ಸ್ವಚ್ಛ, ಯಾವುದೇ ಬಾಕಿ ಇಲ್ಲ.",
    todayCredit: "ಇಂದು {amount} ಉಧಾರ ಹೋಗಿದೆ.",
    todayCollection: "ಇಂದು {amount} ಸಂಗ್ರಹವಾಗಿದೆ.",
    customerCount: "ಖಾತೆಯಲ್ಲಿ {total} ಗ್ರಾಹಕರಿದ್ದಾರೆ, {owing} ಅವರಿಗೆ ಇನ್ನೂ ಬಾಕಿ ಇದೆ.",
    overview: "ಇಂದು {credit} ಉಧಾರ, {payment} ಜಮ. ಒಟ್ಟು ಬಾಕಿ {outstanding} ರೂಪಾಯಿ.",
    retry: "ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ — ದಯವಿಟ್ಟು ಮೊತ್ತವನ್ನು ಮತ್ತೆ ಹೇಳಿ.",
    unnamed: "ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಗಲ್ಲಿ ಹೇಳಿ?",
    sameFirst: "{locality} ನ {first}",
    sameFirstJoin: " ಅಥವಾ ",
    who: "ಯಾರು {names}?",
    amountDue: "{name} ಅವರಿಗೆ ಎಷ್ಟು ರೂಪಾಯಿ?",
    amountPaid: "{name} ಅವರು ಎಷ್ಟು ಜಮ ಮಾಡಿದರು?",
  },
};

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => vars[name] ?? match);
}

/** The retry line — Hinglish original kept verbatim for the default language. */
export const RETRY_MESSAGE = TEMPLATES.hi.retry;

/**
 * "Shivaji Nagar wale Ramesh ya Station Road wale Ramesh?" — asked when two
 * customers share the spoken first name.
 */
export function clarificationQuestion(
  candidates: string[],
  customers: { id: string; name: string; locality: string }[],
  lang: Lang = DEFAULT_LANG,
) {
  const T = TEMPLATES[lang];
  const picks = candidates
    .map((id) => customers.find((customer) => customer.id === id))
    .filter((customer): customer is NonNullable<typeof customer> => Boolean(customer));
  if (!picks.length) return fill(T.unnamed, {});

  const firstNames = new Set(picks.map((customer) => customer.name.split(" ")[0]));
  if (firstNames.size === 1) {
    const first = picks[0]?.name.split(" ")[0] ?? "";
    const list = picks
      .map((customer) => fill(T.sameFirst, { locality: customer.locality, first }))
      .join(T.sameFirstJoin);
    return `${list}?`;
  }
  return fill(T.who, { names: picks.map((customer) => customer.name).join(T.sameFirstJoin) });
}

/** "Meena Devi ke kitne rupaye?" — asked when a customer is known but no amount. */
export function amountQuestion(
  customer: { name: string } | undefined,
  payment: boolean,
  lang: Lang = DEFAULT_LANG,
) {
  const T = TEMPLATES[lang];
  const who = customer?.name ?? t(lang, "common.customer");
  return fill(payment ? T.amountPaid : T.amountDue, { name: who });
}

/** Short, natural line Saathi says back — in the shop's language. */
export function describeReply(
  intent: ParsedIntent,
  ctx: {
    ledger: Ledger;
    /** Present on ParseContext; unused here, accepted so ParseContext fits. */
    recentTransaction?: unknown;
    lang?: Lang;
  },
): string {
  const lang = ctx.lang ?? DEFAULT_LANG;
  const T = TEMPLATES[lang];

  // A held question always speaks as the question itself, whatever the action.
  if (intent.status === "NEEDS_CLARIFICATION") {
    return (
      intent.question ?? clarificationQuestion(intent.candidates ?? [], ctx.ledger.customers, lang)
    );
  }

  const customer = intent.customerId
    ? ctx.ledger.customers.find((item) => item.id === intent.customerId)
    : undefined;
  const balance = customer ? balanceForCustomer(ctx.ledger.transactions, customer.id) : 0;
  const totals = totalsForDay(ctx.ledger.transactions);
  const name = customer?.name ?? t(lang, "common.customer");

  switch (intent.action) {
    case "ADD_UDHAAR":
      return fill(T.credit, {
        name,
        amount: spokenRupees(intent.amount ?? 0, lang),
        balance: formatRupees(balance),
      });
    case "RECEIVE_PAYMENT":
      return fill(T.payment, {
        name,
        amount: spokenRupees(intent.amount ?? 0, lang),
        balance: formatRupees(balance),
      });
    case "CORRECT_ENTRY":
      return fill(T.correct, {
        name,
        amount: spokenRupees(intent.amount ?? 0, lang),
        balance: formatRupees(balance),
      });
    case "NEEDS_CLARIFICATION":
      return (
        intent.question ??
        clarificationQuestion(intent.candidates ?? [], ctx.ledger.customers, lang)
      );
    case "QUERY_SUMMARY": {
      if (intent.query === "customer_balance" && customer) {
        return balance > 0
          ? fill(T.balanceDue, {
              name: customer.name,
              amount: formatRupees(balance),
              locality: customer.locality,
            })
          : fill(T.balanceClear, { name: customer.name });
      }
      if (intent.query === "today_credit")
        return fill(T.todayCredit, { amount: formatRupees(totals.credit) });
      if (intent.query === "today_collection")
        return fill(T.todayCollection, { amount: formatRupees(totals.payment) });
      if (intent.query === "customer_count") {
        const owing = ctx.ledger.customers.filter(
          (item) => balanceForCustomer(ctx.ledger.transactions, item.id) > 0,
        ).length;
        return fill(T.customerCount, {
          total: String(ctx.ledger.customers.length),
          owing: String(owing),
        });
      }
      return fill(T.overview, {
        credit: formatRupees(totals.credit),
        payment: formatRupees(totals.payment),
        outstanding: formatRupees(outstandingTotal(ctx.ledger.transactions)),
      });
    }
    default:
      return T.retry;
  }
}

/** Route-level replies that don't depend on an intent. */
export function silentRecordingReply(lang: Lang = DEFAULT_LANG): string {
  switch (lang) {
    case "en":
      return "No sound from the mic — check the microphone and speak again.";
    case "kn":
      return "ಮೈಕ್‌ನಿಂದ ಧ್ವನಿ ಬರಲಿಲ್ಲ — ಮೈಕ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಮಾತನಾಡಿ.";
    default:
      return "Mic se aawaaz nahi aayi — microphone check karke dobara boliye.";
  }
}

export function writeFailedReply(lang: Lang = DEFAULT_LANG): string {
  switch (lang) {
    case "en":
      return "Couldn't write to the khata. Speak again and I'll retry.";
    case "kn":
      return "ಖಾತೆಯಲ್ಲಿ ಬರೆಯಲು ತೊಂದರೆಯಾಯಿತು. ಮತ್ತೆ ಮಾತನಾಡಿ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸುತ್ತೇನೆ.";
    default:
      return "Khate mein likhne mein dikkat aa gayi. Dobara boliye, main phir se koshish karta hoon.";
  }
}

export function retryReply(lang: Lang = DEFAULT_LANG): string {
  return TEMPLATES[lang].retry;
}
