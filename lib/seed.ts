import type { Customer, Item, Ledger, Transaction } from "@/lib/types";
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

/**
 * A believable kirana shelf — ten moving SKUs across the GST slabs a kirana
 * actually bills at (0% essentials, 5% oil/tea, 12% chips, 18% branded).
 */
const SEED_SHELF: Omit<Item, "updatedAt">[] = [
  { id: "i-atta", name: "Aashirvaad Atta 1 kg", unit: "pc", price: 65, stock: 24, gstRate: 0 },
  { id: "i-milk", name: "Amul Milk 500 ml", unit: "pkt", price: 27, stock: 40, gstRate: 0 },
  {
    id: "i-oil",
    name: "Fortune Sunflower Oil 1 L",
    unit: "pkt",
    price: 149,
    stock: 15,
    gstRate: 5,
  },
  { id: "i-maggi", name: "Maggi Noodles 4-pack", unit: "pkt", price: 56, stock: 30, gstRate: 18 },
  { id: "i-parle", name: "Parle-G 800 g", unit: "pc", price: 75, stock: 20, gstRate: 18 },
  { id: "i-salt", name: "Tata Salt 1 kg", unit: "pkt", price: 28, stock: 50, gstRate: 0 },
  {
    id: "i-colgate",
    name: "Colgate Strong Teeth 200 g",
    unit: "pc",
    price: 95,
    stock: 12,
    gstRate: 18,
  },
  { id: "i-surf", name: "Surf Excel 1 kg", unit: "pkt", price: 115, stock: 18, gstRate: 18 },
  { id: "i-tea", name: "Red Label Tea 500 g", unit: "pkt", price: 235, stock: 10, gstRate: 5 },
  { id: "i-bingo", name: "Bingo Mad Angles", unit: "pkt", price: 20, stock: 25, gstRate: 12 },
];

export const SEED_ITEMS: Item[] = SEED_SHELF.map((item) => ({
  ...item,
  updatedAt: "2026-01-01T00:00:00.000Z",
}));
