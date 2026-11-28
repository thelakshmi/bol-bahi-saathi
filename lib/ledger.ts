import { dayKey, isToday } from "@/lib/format";
import type { Ledger, Transaction } from "@/lib/types";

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
