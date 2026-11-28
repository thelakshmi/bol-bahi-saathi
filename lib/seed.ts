import type { Customer, Ledger, Transaction } from "@/lib/types";
import { IST } from "@/lib/format";

/**
 * Six believable kirana customers — including two Rameshs in different
 * localities so voice disambiguation works the moment the app boots.
 * Devanagari forms let a Hindi transcript ("रमेश के तीन सौ चालीस") still match.
 */
export const SEED_CUSTOMERS: Customer[] = [
  {
    id: "c-meena",
    name: "Meena Devi",
    nameHi: "मीना देवी",
    initials: "MD",
    locality: "Ganesh Peth",
    localityHi: "गणेश पेठ",
    phone: "919876543210",
  },
  {
    id: "c-ramesh-patil",
    name: "Ramesh Patil",
    nameHi: "रमेश पाटील",
    initials: "RP",
    locality: "Shivaji Nagar",
    localityHi: "शिवाजी नगर",
    phone: "919822334455",
  },
  {
    id: "c-ramesh-kumar",
    name: "Ramesh Kumar",
    nameHi: "रमेश कुमार",
    initials: "RK",
    locality: "Station Road",
    localityHi: "स्टेशन रोड",
    phone: "919845667788",
  },
  {
    id: "c-kavita",
    name: "Kavita Sharma",
    nameHi: "कविता शर्मा",
    initials: "KS",
    locality: "Shivaji Nagar",
    localityHi: "शिवाजी नगर",
    phone: "919765443322",
  },
  {
    id: "c-suresh",
    name: "Suresh Yadav",
    nameHi: "सुरेश यादव",
    initials: "SY",
    locality: "Market Road",
    localityHi: "मार्केट रोड",
    phone: "919911223344",
  },
  {
    id: "c-fatima",
    name: "Fatima Sheikh",
    nameHi: "फातिमा शेख",
    initials: "FS",
    locality: "Station Road",
    localityHi: "स्टेशन रोड",
    phone: "919000112233",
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

/** Seven days of trading; every customer ends with a believable pending baki. */
const SEED_ENTRIES: SeedEntry[] = [
  ["c-meena", 0, "08:42", "credit", 450, "Monthly groceries"],
  ["c-suresh", 0, "09:38", "payment", 600, "Cash received"],
  ["c-ramesh-patil", 0, "10:56", "credit", 340, "Rice & cooking oil"],
  ["c-kavita", 0, "12:24", "credit", 280, "Household essentials"],
  ["c-fatima", 0, "13:10", "payment", 250, "UPI received"],

  ["c-ramesh-kumar", 1, "09:15", "credit", 560, "Evening supplies"],
  ["c-kavita", 1, "13:40", "payment", 320, "UPI received"],
  ["c-suresh", 1, "17:05", "credit", 210, "Snacks & drinks"],

  ["c-meena", 2, "10:20", "credit", 680, "Monthly order"],
  ["c-ramesh-patil", 2, "16:10", "payment", 150, "Part payment"],

  ["c-ramesh-kumar", 3, "15:45", "payment", 400, "Cash received"],
  ["c-suresh", 3, "12:30", "credit", 275, "Cooking oil"],
  ["c-fatima", 3, "18:20", "credit", 450, "Family monthly order"],

  ["c-kavita", 4, "09:30", "credit", 640, "Monthly groceries"],
  ["c-meena", 4, "14:50", "payment", 220, "UPI received"],

  ["c-ramesh-patil", 5, "10:05", "credit", 310, "Tea & biscuits"],
  ["c-ramesh-kumar", 5, "17:40", "credit", 260, "Evening supplies"],
  ["c-fatima", 5, "13:25", "payment", 180, "Cash received"],

  ["c-suresh", 6, "09:50", "credit", 530, "Monthly groceries"],
  ["c-kavita", 6, "14:15", "payment", 290, "UPI received"],
  ["c-meena", 6, "18:30", "credit", 260, "Household essentials"],
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** An instant `dayOffset` days ago at `timeLabel` IST (clamped into the past). */
function seedInstant(dayOffset: number, timeLabel: string, index: number) {
  const [hour = 0, minute = 0] = timeLabel.split(":").map(Number);
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const istMidnightUtc =
    Date.parse(`${todayKey}T00:00:00Z`) - IST_OFFSET_MS - dayOffset * 86_400_000;
  let instant = istMidnightUtc + (hour * 60 + minute) * 60_000;
  if (dayOffset === 0) {
    // Never seed an entry that is still in the future on the shopkeeper's clock.
    instant = Math.min(instant, Date.now() - (index + 1) * 6 * 60_000);
  }
  return new Date(instant).toISOString();
}

export function createSeedLedger(): Ledger {
  const transactions: Transaction[] = SEED_ENTRIES.map(
    ([customerId, dayOffset, time, type, amount, note], index) => ({
      id: `seed-${index + 1}`,
      customerId,
      amount,
      type,
      note,
      createdAt: seedInstant(dayOffset, time, index),
    }),
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    customers: SEED_CUSTOMERS.map((customer) => ({ ...customer })),
    transactions,
  };
}
