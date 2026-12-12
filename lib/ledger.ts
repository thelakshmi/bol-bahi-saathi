import { dayKey, isToday } from "@/lib/format";
import type { Customer, Ledger, Transaction } from "@/lib/types";

/** Net udhaar a customer still owes: credits minus payments. */
export function balanceForCustomer(transactions: Transaction[], customerId: string) {
  return transactions.reduce((balance, transaction) => {
    if (transaction.customerId !== customerId) return balance;
    return balance + (transaction.type === "credit" ? transaction.amount : -transaction.amount);
  }, 0);
}

export function balancesByCustomer(transactions: Transaction[]) {
  const map: Record<string, number> = {};
  for (const transaction of transactions) {
    const current = map[transaction.customerId] ?? 0;
    map[transaction.customerId] =
      current + (transaction.type === "credit" ? transaction.amount : -transaction.amount);
  }
  return map;
}

/** Udhaar given and cash collected on the current IST day. */
export function totalsForDay(transactions: Transaction[], day = new Date()) {
  const key = dayKey(day);
  return transactions.reduce(
    (totals, transaction) => {
      if (dayKey(transaction.createdAt) !== key) return totals;
      totals[transaction.type] += transaction.amount;
      return totals;
    },
    { credit: 0, payment: 0 },
  );
}

/** Everything still owed to the shop across the whole khata. */
export function outstandingTotal(transactions: Transaction[]) {
  return transactions.reduce(
    (total, transaction) =>
      total + (transaction.type === "credit" ? transaction.amount : -transaction.amount),
    0,
  );
}

export function lastActivityFor(transactions: Transaction[], customerId: string) {
  let latest: Transaction | null = null;
  for (const transaction of transactions) {
    if (transaction.customerId !== customerId) continue;
    if (!latest || transaction.createdAt > latest.createdAt) latest = transaction;
  }
  return latest;
}

export function summaryFor(ledger: Ledger) {
  const today = totalsForDay(ledger.transactions);
  return {
    outstanding: outstandingTotal(ledger.transactions),
    todayCredit: today.credit,
    todayPayment: today.payment,
    customerCount: ledger.customers.length,
    withBalance: ledger.customers.filter(
      (customer) => balanceForCustomer(ledger.transactions, customer.id) > 0,
    ).length,
  };
}

export function sortNewestFirst(transactions: Transaction[]) {
  return [...transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function todayTransactions(transactions: Transaction[]) {
  return sortNewestFirst(transactions.filter((transaction) => isToday(transaction.createdAt)));
}

/* -------------------------------------------------------------------------- */
/* WhatsApp reminder                                                           */
/* -------------------------------------------------------------------------- */

/** Pre-filled nudge the shopkeeper can send in one tap. */
export function whatsappReminder(
  customer: {
    name: string;
    phone: string;
    locality: string;
  },
  balance: number,
) {
  const message =
    balance > 0
      ? `Namaste ${customer.name} ji, ${customer.locality} wale Raju Kirana Store ka baaki amount ${new Intl.NumberFormat("en-IN").format(balance)} rupaye hai. Kab jama karenge? Dhanyavaad. — Raju Kirana Store`
      : `Namaste ${customer.name} ji, aapka khata saaf hai. Dhanyavaad! — Raju Kirana Store`;
  return `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

/** Cash-in / udhaar-out entry a voice command produces. */
export function makeTransaction(input: {
  customerId: string;
  amount: number;
  type: "credit" | "payment";
  note?: string;
  id?: string;
  createdAt?: string;
}): Transaction {
  return {
    id: input.id ?? crypto.randomUUID(),
    customerId: input.customerId,
    amount: Math.round(input.amount),
    type: input.type,
    note: input.note ?? (input.type === "credit" ? "Voice khata entry" : "Payment received"),
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* Customers typed in by hand                                                  */
/* -------------------------------------------------------------------------- */

/** "Ramesh Patil" → "RP", "सुनीता देवी" → "सुद". */
export function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? "")
      .join("") || "?"
  ).toUpperCase();
}

/** URL-safe id fragment: "Ramesh Patil" → "ramesh-patil". */
export function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "customer"
  );
}

/** Accepts "9876543210", "09876543210", "+91 98765 43210" → "919876543210". */
export function normalizePhone(raw: string) {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

function hasIndicScript(text: string) {
  // Devanagari or Kannada — whichever script the shopkeeper typed in.
  return /[ऀ-ॿಀ-೿]/.test(text);
}

/** A customer the shopkeeper just typed in — any script is welcome. */
export function makeCustomer(input: {
  name: string;
  locality?: string;
  phone?: string;
  id?: string;
}): Customer {
  const name = input.name.trim();
  const locality = input.locality?.trim() ?? "";
  return {
    id: input.id ?? `c-${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    nameHi: hasIndicScript(name) ? name : "",
    initials: initialsFor(name),
    locality,
    localityHi: hasIndicScript(locality) ? locality : "",
    phone: normalizePhone(input.phone ?? ""),
  };
}

/** Applies an entry to a ledger copy — the single rule the whole app obeys. */
export function applyTransaction(ledger: Ledger, transaction: Transaction): Ledger {
  return { ...ledger, transactions: [transaction, ...ledger.transactions] };
}

export function replaceTransaction(ledger: Ledger, id: string, amount: number): Ledger {
  return {
    ...ledger,
    transactions: ledger.transactions.map((transaction) =>
      transaction.id === id ? { ...transaction, amount: Math.round(amount) } : transaction,
    ),
  };
}

export function removeTransaction(ledger: Ledger, id: string): Ledger {
  return { ...ledger, transactions: ledger.transactions.filter((item) => item.id !== id) };
}
