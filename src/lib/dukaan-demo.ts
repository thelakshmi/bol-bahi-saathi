/**
 * Dukaan Saathi — demo ledger.
 *
 * Pure helpers for the hackathon prototype: seed data, transaction maths and the
 * natural-language command parser. Everything here is deterministic and side-effect
 * free (except the explicitly browser-local storage helpers at the bottom).
 */

export type Customer = {
  id: string;
  name: string;
  initials: string;
  phone: string;
  area: string;
};

/**
 * A single khata entry.
 *
 * `dayOffset` is the demo calendar: 0 = today, 1 = yesterday, 2 = the day before that.
 * It is a fixed constant in the seed data on purpose. A "today" derived from each
 * machine's wall clock differs between the server render (UTC) and the browser render
 * (local time) around midnight, which breaks hydration. `timeLabel` is the local clock
 * label shown in the ledger; `createdAt` keeps the real instant for sorting.
 */
export type Transaction = {
  id: string;
  customerId: string;
  amount: number;
  type: "credit" | "payment";
  note: string;
  createdAt: string;
  dayOffset: number;
  timeLabel: string;
};

export type DemoData = { customers: Customer[]; transactions: Transaction[] };

export type QueryTopic =
  | "today_credit"
  | "today_collection"
  | "outstanding"
  | "customer_count"
  | "customer_balance"
  | "overview";

export type CommandResult =
  | {
      kind: "draft";
      type: "credit" | "payment";
      amount: number;
      customerIds: string[];
      phrase: string;
    }
  | { kind: "correction"; amount: number; phrase: string }
  | { kind: "query"; topic: QueryTopic; customerId?: string | undefined; phrase: string }
  | { kind: "unclear"; phrase: string };

export const DEMO_STORAGE_KEY = "dukaan-saathi-demo-v2";

/* -------------------------------------------------------------------------- */
/* Dates                                                                       */
/* -------------------------------------------------------------------------- */

/** Local calendar day as `YYYY-MM-DD`. */
export function localDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/* -------------------------------------------------------------------------- */
/* Seed data                                                                   */
/* -------------------------------------------------------------------------- */

const SEED_CUSTOMERS: Customer[] = [
  { id: "c-meena-d", name: "Meena Devi", initials: "MD", phone: "•••• 5086", area: "Ganesh Peth" },
  {
    id: "c-suresh-y",
    name: "Suresh Yadav",
    initials: "SY",
    phone: "•••• 7193",
    area: "Market Road",
  },
  {
    id: "c-ramesh-p",
    name: "Ramesh Patil",
    initials: "RP",
    phone: "•••• 2841",
    area: "Shivaji Nagar",
  },
  {
    id: "c-kavita-s",
    name: "Kavita Sharma",
    initials: "KS",
    phone: "•••• 9042",
    area: "Shivaji Nagar",
  },
  { id: "c-imran-k", name: "Imran Khan", initials: "IK", phone: "•••• 6610", area: "Market Road" },
  {
    id: "c-ramesh-g",
    name: "Ramesh Gupta",
    initials: "RG",
    phone: "•••• 1327",
    area: "Station Chowk",
  },
  {
    id: "c-vijay-j",
    name: "Vijay Joshi",
    initials: "VJ",
    phone: "•••• 4470",
    area: "Station Chowk",
  },
  {
    id: "c-fatima-s",
    name: "Fatima Sheikh",
    initials: "FS",
    phone: "•••• 8832",
    area: "Market Road",
  },
];

type SeedEntry = [
  customerId: string,
  dayOffset: number,
  timeLabel: string,
  type: "credit" | "payment",
  amount: number,
  note: string,
];

/**
 * Seven days of trading for a Pune kirana store. `dayOffset` 0 is "today".
 * The totals are chosen so every customer ends with a positive, believable baki.
 */
const SEED_ENTRIES: SeedEntry[] = [
  ["c-meena-d", 0, "08:42", "credit", 450, "Monthly groceries"],
  ["c-suresh-y", 0, "09:38", "payment", 600, "Cash received"],
  ["c-ramesh-p", 0, "10:56", "credit", 340, "Rice & cooking oil"],
  ["c-kavita-s", 0, "12:24", "credit", 280, "Household essentials"],
  ["c-imran-k", 0, "14:10", "payment", 500, "UPI received"],
  ["c-vijay-j", 0, "16:45", "payment", 180, "Cash received"],
  ["c-ramesh-p", 0, "18:12", "credit", 720, "Weekly groceries"],
  ["c-meena-d", 0, "19:05", "payment", 250, "Cash received"],

  ["c-ramesh-g", 1, "09:15", "credit", 560, "Evening supplies"],
  ["c-kavita-s", 1, "13:40", "payment", 320, "UPI received"],
  ["c-suresh-y", 1, "17:05", "credit", 210, "Snacks & drinks"],

  ["c-imran-k", 2, "10:20", "credit", 680, "Monthly order"],
  ["c-ramesh-p", 2, "16:10", "payment", 150, "Part payment"],

  ["c-meena-d", 3, "08:55", "credit", 390, "Vegetables & milk"],
  ["c-suresh-y", 3, "12:30", "credit", 275, "Cooking oil"],
  ["c-ramesh-g", 3, "15:45", "payment", 400, "Cash received"],
  ["c-vijay-j", 3, "18:20", "credit", 450, "Family monthly order"],

  ["c-kavita-s", 4, "09:30", "credit", 640, "Monthly groceries"],
  ["c-imran-k", 4, "14:50", "payment", 220, "UPI received"],
  ["c-imran-k", 4, "19:15", "credit", 240, "Stationery & snacks"],

  ["c-ramesh-p", 5, "10:05", "credit", 310, "Tea & biscuits"],
  ["c-meena-d", 5, "13:25", "payment", 180, "Cash received"],
  ["c-ramesh-g", 5, "17:40", "credit", 260, "Evening supplies"],

  ["c-suresh-y", 6, "09:50", "credit", 530, "Monthly groceries"],
  ["c-kavita-s", 6, "14:15", "payment", 290, "UPI received"],
  ["c-fatima-s", 6, "18:30", "credit", 260, "Household essentials"],
];

/** Builds the instant for a seed entry so the ledger can sort by real time. */
function seedInstant(dayOffset: number, timeLabel: string) {
  const [hour = 0, minute = 0] = timeLabel.split(":").map(Number);
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

export function createSeedData(): DemoData {
  const transactions: Transaction[] = SEED_ENTRIES.map(
    ([customerId, dayOffset, timeLabel, type, amount, note], index) => ({
      id: `seed-${index + 1}`,
      customerId,
      amount,
      type,
      note,
      dayOffset,
      timeLabel,
      createdAt: seedInstant(dayOffset, timeLabel),
    }),
  );
  return { customers: SEED_CUSTOMERS.map((customer) => ({ ...customer })), transactions };
}

/* -------------------------------------------------------------------------- */
/* Storage (browser-local, demo scoped)                                       */
/* -------------------------------------------------------------------------- */

function isDemoData(value: unknown): value is DemoData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<DemoData>;
  if (!Array.isArray(candidate.customers) || !Array.isArray(candidate.transactions)) return false;
  return candidate.transactions.every(
    (transaction) =>
      transaction &&
      typeof transaction.id === "string" &&
      typeof transaction.customerId === "string" &&
      typeof transaction.amount === "number" &&
      (transaction.type === "credit" || transaction.type === "payment"),
  );
}

export function readSavedData(): DemoData | null {
  try {
    const saved = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (isDemoData(parsed)) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function saveDemoData(data: DemoData) {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // The in-memory demo remains usable when browser storage is unavailable.
  }
}

export function clearSavedData() {
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Nothing to clear when browser storage is unavailable.
  }
}

/* -------------------------------------------------------------------------- */
/* Ledger maths                                                                */
/* -------------------------------------------------------------------------- */

export function balanceForCustomer(transactions: Transaction[], customerId: string) {
  return transactions.reduce((balance, transaction) => {
    if (transaction.customerId !== customerId) return balance;
    return balance + (transaction.type === "credit" ? transaction.amount : -transaction.amount);
  }, 0);
}

/** Credit given and payment collected on a single demo day (0 = today). */
export function totalsForDay(transactions: Transaction[], dayOffset = 0) {
  return transactions.reduce(
    (totals, transaction) => {
      if (transaction.dayOffset !== dayOffset) return totals;
      totals[transaction.type] += transaction.amount;
      return totals;
    },
    { credit: 0, payment: 0 },
  );
}

export function outstandingTotal(transactions: Transaction[]) {
  return transactions.reduce(
    (total, transaction) =>
      total + (transaction.type === "credit" ? transaction.amount : -transaction.amount),
    0,
  );
}

export function customersWithBalance(data: DemoData) {
  return data.customers.filter(
    (customer) => balanceForCustomer(data.transactions, customer.id) > 0,
  );
}

export type DailyPoint = {
  key: string;
  label: string;
  dateLabel: string;
  credit: number;
  payment: number;
};

/** Last `days` demo days, oldest first — the shape the insights chart draws. */
export function dailySeries(transactions: Transaction[], days = 7): DailyPoint[] {
  const points: DailyPoint[] = [];
  const today = new Date();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const totals = totalsForDay(transactions, offset);
    points.push({
      key: localDay(date),
      label: offset === 0 ? "Today" : date.toLocaleDateString("en-IN", { weekday: "short" }),
      dateLabel: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      credit: totals.credit,
      payment: totals.payment,
    });
  }
  return points;
}

/** Newest first inside a day, then by day — the order the ledger shows. */
export function sortTransactions(transactions: Transaction[]) {
  return [...transactions].sort((a, b) => {
    if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
    return a.timeLabel.localeCompare(b.timeLabel);
  });
}

export function formatRupees(amount: number) {
  return `₹${Math.abs(amount).toLocaleString("en-IN")}`;
}

/* -------------------------------------------------------------------------- */
/* Natural language parsing                                                    */
/* -------------------------------------------------------------------------- */

/** Common spoken amounts, so "sau rupaye" is understood without digits. */
const SPOKEN_NUMBERS: Record<string, number> = {
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  bish: 20,
  bees: 20,
  tees: 30,
  chalis: 40,
  pachas: 50,
  pach: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
  navas: 90,
  sau: 100,
};

/** Words that mark an amount as money rather than an ordinary count. */
const CURRENCY_WORDS = new Set([
  "rupee",
  "rupees",
  "rupaiya",
  "rupay",
  "rupaye",
  "rs",
  "paisa",
  "paise",
]);

/** `1,200` must not be read as `1`. */
const AMOUNT_PATTERN =
  /(?:₹|rs\.?\s*)?(\d{1,3}(?:,\d{2,3})+|\d{1,7})(?:\s*(?:rupees?|rup(?:aye|ay|ai)?))?/i;

export function extractAmount(phrase: string): number {
  const numeric = phrase.match(AMOUNT_PATTERN);
  if (numeric?.[1]) return Number(numeric[1].replace(/,/g, ""));
  const words = phrase
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    if (!word) continue;
    const spoken = SPOKEN_NUMBERS[word];
    if (!spoken) continue;
    // "do" and "ek" are ordinary words in Hindi as well as numbers, so a small spoken
    // number only counts when a currency word sits next to it.
    const nearCurrency = words.slice(index + 1, index + 3).some((next) => CURRENCY_WORDS.has(next));
    if (spoken >= 10 || nearCurrency) return spoken;
  }
  return 0;
}

function phraseWords(phrase: string) {
  return phrase
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Customers mentioned by name or by area, in the order they appear in the list. */
export function matchCustomers(phrase: string, customers: Customer[]) {
  const words = phraseWords(phrase);
  const matched: string[] = [];
  for (const customer of customers) {
    const tokens = [
      ...customer.name.toLowerCase().split(/\s+/),
      ...customer.area.toLowerCase().split(/\s+/),
    ].filter((token) => token.length > 2);
    const hit = tokens.some((token) => {
      if (words.includes(token)) return true;
      // "Rameshpatil" typed as one word still matches the customer.
      return (
        token.length >= 4 &&
        words.some((word) => word.length > token.length && word.startsWith(token))
      );
    });
    if (hit) matched.push(customer.id);
  }
  return matched;
}

const EXPLICIT_QUESTION =
  /kitna|kitne|kya|kaise|kaisay|bata|batao|kis|kaun|how much|how many|what is|show me/;
const CORRECTION_WORDS = /nahi|nahin|nahee|correct|instead|change|galat|matlab|rehne do|ruk/;
const CREDIT_WORDS =
  /udhaar|udaar|udhar|udhaar|de diya|de dijiye|de dena|de deni|dena|lena|lene|liya|debt|owe|kharch/;
const PAYMENT_WORDS =
  /diye|diya|dila|dijiye|dijiya|de diye|de diya|jama|wapas|paid|payment|received|bheja|bheje|mila|mil chuka|collect/;
const COLLECTION_WORDS =
  /collection|collect|aaya|aayi|aaye|mila|mil|paisa aay|paise aay|paisa mil|paise mil|received/;
const OUTSTANDING_WORDS = /total|baki|balance|overall|jama|poora|pura|sab/;
const COUNT_WORDS = /customer|customers|log|people|kitne log|how many/;

/** Which question the shopkeeper is asking. */
export function detectTopic(phrase: string): QueryTopic | null {
  const normalized = phrase.toLowerCase();
  if (COLLECTION_WORDS.test(normalized)) return "today_collection";
  if (OUTSTANDING_WORDS.test(normalized)) return "outstanding";
  if (COUNT_WORDS.test(normalized)) return "customer_count";
  if (CREDIT_WORDS.test(normalized)) return "today_credit";
  return null;
}

/** Credit given or payment received? */
export function detectEntryType(phrase: string): "credit" | "payment" {
  const normalized = phrase.toLowerCase();
  if (CREDIT_WORDS.test(normalized)) return "credit";
  if (PAYMENT_WORDS.test(normalized)) return "payment";
  return "credit";
}

export function parseCommand(
  phrase: string,
  customers: Customer[],
  hasDraft: boolean,
): CommandResult {
  const normalized = phrase.toLowerCase().trim();
  if (!normalized) return { kind: "unclear", phrase };

  const amount = extractAmount(normalized);
  const customerIds = matchCustomers(normalized, customers);
  const singleCustomerId = customerIds.length === 1 ? customerIds[0] : undefined;

  if (EXPLICIT_QUESTION.test(normalized)) {
    const wantsBalance = /baki|balance|udhaar|udaar|owe|debt/.test(normalized);
    if (wantsBalance && customerIds.length > 0) {
      return { kind: "query", topic: "customer_balance", customerId: singleCustomerId, phrase };
    }
    return {
      kind: "query",
      topic: detectTopic(normalized) ?? "overview",
      customerId: singleCustomerId,
      phrase,
    };
  }

  if (hasDraft && amount > 0 && CORRECTION_WORDS.test(normalized)) {
    return { kind: "correction", amount, phrase };
  }

  if (!amount) {
    if (customerIds.length > 0) {
      if (/baki|balance/.test(normalized)) {
        return { kind: "query", topic: "customer_balance", customerId: singleCustomerId, phrase };
      }
      return { kind: "unclear", phrase };
    }
    const topic = detectTopic(normalized);
    if (topic) return { kind: "query", topic, phrase };
    return { kind: "unclear", phrase };
  }

  if (!customerIds.length) return { kind: "unclear", phrase };

  return { kind: "draft", type: detectEntryType(normalized), amount, customerIds, phrase };
}

/* -------------------------------------------------------------------------- */
/* Answers                                                                     */
/* -------------------------------------------------------------------------- */

function entriesForDay(transactions: Transaction[], dayOffset: number) {
  return transactions.filter((transaction) => transaction.dayOffset === dayOffset);
}

/** A plain-language answer to a shopkeeper question, computed from the ledger. */
export function answerQuestion(question: string, data: DemoData): string {
  const result = parseCommand(question, data.customers, false);
  const dayTotals = totalsForDay(data.transactions);
  const todayEntries = entriesForDay(data.transactions, 0);
  const outstanding = outstandingTotal(data.transactions);
  const withBalance = customersWithBalance(data);

  if (result.kind === "query") {
    if (result.topic === "customer_balance" && result.customerId) {
      const customer = data.customers.find((item) => item.id === result.customerId);
      if (customer) {
        const balance = balanceForCustomer(data.transactions, customer.id);
        return balance > 0
          ? `${customer.name} ka baki ${formatRupees(balance)} hai — ${customer.area} se udhaar lena hai.`
          : `${customer.name} ka khata saaf hai, koi baki nahi hai.`;
      }
    }
    if (result.topic === "today_collection") {
      return `Aaj ${formatRupees(dayTotals.payment)} collect hua hai — ${todayEntries.filter((entry) => entry.type === "payment").length} payments.`;
    }
    if (result.topic === "outstanding") {
      return `Poore khata mein ${formatRupees(outstanding)} baki hai, ${withBalance.length} customers par.`;
    }
    if (result.topic === "customer_count") {
      return `Aapke khata mein ${data.customers.length} customers hain, ${withBalance.length} ke paas abhi balance hai.`;
    }
    if (result.topic === "today_credit") {
      return `Aaj ${formatRupees(dayTotals.credit)} ka udhaar diya gaya hai — ${todayEntries.filter((entry) => entry.type === "credit").length} entries.`;
    }
  }

  return `Aaj ${formatRupees(dayTotals.credit)} udhaar diya, ${formatRupees(dayTotals.payment)} collect hua. Poora baki ${formatRupees(outstanding)} hai.`;
}

/* -------------------------------------------------------------------------- */
/* Demo script                                                                 */
/* -------------------------------------------------------------------------- */

export const DEMO_PHRASES = [
  "Ramesh ko 340 udhaar.",
  "Nahi, 430.",
  "Suresh ne 200 diye.",
  "Meena ka baki kitna hai?",
  "Aaj kitna udhaar gaya?",
];
