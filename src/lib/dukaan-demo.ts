export type Customer = {
  id: string;
  name: string;
  initials: string;
  phone: string;
  area: string;
};

export type Transaction = {
  id: string;
  customerId: string;
  amount: number;
  type: "credit" | "payment";
  note: string;
  createdAt: string;
};

export type DemoData = { customers: Customer[]; transactions: Transaction[] };

export type CommandResult =
  | { kind: "draft"; type: "credit" | "payment"; amount: number; customerIds: string[]; phrase: string }
  | { kind: "correction"; amount: number; phrase: string }
  | { kind: "query"; phrase: string }
  | { kind: "unclear"; phrase: string };

const STORAGE_KEY = "dukaan-saathi-demo-v1";

export function localDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export function createSeedData(): DemoData {
  const customers: Customer[] = [
    { id: "c-ramesh-p", name: "Ramesh Patil", initials: "RP", phone: "•••• 2841", area: "Shivaji Nagar" },
    { id: "c-suresh-y", name: "Suresh Yadav", initials: "SY", phone: "•••• 7193", area: "Market Road" },
    { id: "c-meena-d", name: "Meena Devi", initials: "MD", phone: "•••• 5086", area: "Ganesh Peth" },
    { id: "c-ramesh-g", name: "Ramesh Gupta", initials: "RG", phone: "•••• 1327", area: "Station Chowk" },
    { id: "c-kavita-s", name: "Kavita Sharma", initials: "KS", phone: "•••• 9042", area: "Shivaji Nagar" },
    { id: "c-imran-k", name: "Imran Khan", initials: "IK", phone: "•••• 6610", area: "Market Road" },
  ];
  const transactions: Transaction[] = [
    { id: "seed-1", customerId: "c-meena-d", amount: 450, type: "credit", note: "Monthly groceries", createdAt: minutesAgo(42) },
    { id: "seed-2", customerId: "c-suresh-y", amount: 600, type: "payment", note: "Cash received", createdAt: minutesAgo(78) },
    { id: "seed-3", customerId: "c-ramesh-p", amount: 340, type: "credit", note: "Rice & cooking oil", createdAt: minutesAgo(126) },
    { id: "seed-4", customerId: "c-kavita-s", amount: 280, type: "credit", note: "Household essentials", createdAt: minutesAgo(183) },
    { id: "seed-5", customerId: "c-imran-k", amount: 500, type: "payment", note: "UPI received", createdAt: minutesAgo(240) },
    { id: "seed-6", customerId: "c-ramesh-p", amount: 720, type: "credit", note: "Weekly groceries", createdAt: minutesAgo(24 * 60 + 35) },
    { id: "seed-7", customerId: "c-suresh-y", amount: 400, type: "credit", note: "Monthly groceries", createdAt: minutesAgo(27 * 60) },
    { id: "seed-8", customerId: "c-meena-d", amount: 250, type: "payment", note: "Cash received", createdAt: minutesAgo(30 * 60) },
  ];
  return { customers, transactions };
}

export function readSavedData(): DemoData | null {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as DemoData;
    if (Array.isArray(parsed.customers) && Array.isArray(parsed.transactions)) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function saveDemoData(data: DemoData) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // The in-memory demo remains usable when browser storage is unavailable.
  }
}

export function balanceForCustomer(transactions: Transaction[], customerId: string) {
  return transactions.reduce((balance, transaction) => {
    if (transaction.customerId !== customerId) return balance;
    return balance + (transaction.type === "credit" ? transaction.amount : -transaction.amount);
  }, 0);
}

export function totalsForDay(transactions: Transaction[], date = localDay()) {
  return transactions.reduce(
    (totals, transaction) => {
      if (localDay(new Date(transaction.createdAt)) !== date) return totals;
      totals[transaction.type] += transaction.amount;
      return totals;
    },
    { credit: 0, payment: 0 },
  );
}

export function outstandingTotal(transactions: Transaction[]) {
  return transactions.reduce((total, transaction) => total + (transaction.type === "credit" ? transaction.amount : -transaction.amount), 0);
}

export function parseCommand(phrase: string, customers: Customer[], hasDraft: boolean): CommandResult {
  const normalized = phrase.toLowerCase().trim();
  const amountMatch = normalized.match(/(?:₹|rs\.?\s*)?(\d{1,7})(?:\s*(?:rupees?|rup(?:aye|ay|ai)?))?/i);
  const amount = amountMatch ? Number(amountMatch[1]) : 0;
  if (/aaj|today/.test(normalized) && /kitna|how much|udhaar|credit|collection|payment/.test(normalized)) {
    return { kind: "query", phrase };
  }
  if (hasDraft && /nahi|nahin|no|correct|instead|change/.test(normalized) && amount > 0) {
    return { kind: "correction", amount, phrase };
  }
  if (!amount) return { kind: "unclear", phrase };

  const type: "credit" | "payment" = /diye|diya|jama|wapas|paid|payment|received|bheje/.test(normalized) ? "payment" : "credit";
  const candidates = customers.filter((customer) => {
    const tokens = customer.name.toLowerCase().split(/\s+/);
    return tokens.some((token) => token.length > 2 && normalized.includes(token));
  });
  if (!candidates.length) return { kind: "unclear", phrase };
  return { kind: "draft", type, amount, customerIds: candidates.map((customer) => customer.id), phrase };
}

export function formatRupees(amount: number) {
  return `₹${Math.abs(amount).toLocaleString("en-IN")}`;
}

export const DEMO_PHRASES = [
  "Ramesh ko 340 udhaar.",
  "Nahi, 430.",
  "Suresh ne 200 diye.",
  "Aaj kitna udhaar gaya?",
];