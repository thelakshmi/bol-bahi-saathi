import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabaseKey } from "@/lib/env";
import { createSeedLedger, SEED_ITEMS } from "@/lib/seed";
import type {
  Bill,
  BillLine,
  Customer,
  Item,
  Ledger,
  StorageProvider,
  Transaction,
} from "@/lib/types";

/**
 * Persistence layer.
 *
 * Supabase is the source of truth when `SUPABASE_URL` + a key are configured;
 * otherwise the layer reports `local` and the browser keeps the ledger in
 * `localStorage`. The API routes only ever go through this module, so the two
 * modes are interchangeable.
 */

export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && supabaseKey());
}

let client: SupabaseClient | null = null;

function supabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (client) return client;
  client = createClient(process.env.SUPABASE_URL as string, supabaseKey(), {
    auth: { persistSession: false },
  });
  return client;
}

/**
 * Outage guard.
 *
 * When Supabase cannot be reached (DNS failure, timeout) or rejects a query,
 * every request would otherwise pay the full network timeout — and voice
 * entries would fail to save at all — while the browser is perfectly capable
 * of running the posted ledger itself. Report `local` for a minute instead:
 * the routes keep the app usable from `body.ledger`, the client keeps its
 * shadow copy in `localStorage`, and the database is probed again once the
 * cooldown expires.
 */
let unavailableUntil = 0;
let lastFailure = "";
const COOLDOWN_MS = 60_000;

function openCooldown(reason: string) {
  unavailableUntil = Date.now() + COOLDOWN_MS;
  lastFailure = reason;
  console.error(`[storage] supabase cooling down ${COOLDOWN_MS / 1000}s — ${reason}`);
}

/** Runs a database operation, opening the outage cooldown when it fails. */
async function withCooldown<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    openCooldown(error instanceof Error ? error.message : String(error));
    throw error;
  }
}

export function storageProvider(): StorageProvider {
  if (!isSupabaseConfigured()) return "local";
  if (Date.now() < unavailableUntil) return "local";
  return "supabase";
}

/** Loads the ledger, seeding Supabase the first time the shop opens the app. */
export async function loadLedger(): Promise<Ledger> {
  if (Date.now() < unavailableUntil) {
    // Fail fast: /api/ledger's catch reports the outage immediately instead of
    // charging another full network timeout on every page load.
    throw new Error(`supabase unavailable (${lastFailure})`);
  }
  const db = supabase();
  if (!db) return createSeedLedger();

  return withCooldown(async () => {
    const [customers, transactions] = await Promise.all([
      db.from("customers").select("*").order("name"),
      db.from("transactions").select("*").order("created_at", { ascending: false }),
    ]);

    if (customers.error) throw new Error(`customers: ${customers.error.message}`);
    if (transactions.error) throw new Error(`transactions: ${transactions.error.message}`);

    const rows = (customers.data ?? []) as CustomerRow[];
    const ledgerTransactions = (transactions.data ?? []) as TransactionRow[];

    if (!rows.length) return await seedRemote(db);

    return {
      customers: rows.map(fromCustomerRow),
      transactions: ledgerTransactions.map(fromTransactionRow),
    };
  });
}

export async function writeEntry(transaction: Transaction): Promise<{ balance: number }> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { data, error } = await db.rpc("add_transaction", {
      p_id: transaction.id,
      p_customer_id: transaction.customerId,
      p_amount: transaction.amount,
      p_type: transaction.type,
      p_note: transaction.note,
      p_created_at: transaction.createdAt,
    });
    if (error) throw new Error(`add_transaction: ${error.message}`);
    return { balance: Number((data as { balance?: number })?.balance ?? 0) };
  });
}

export async function correctEntry(id: string, amount: number): Promise<{ balance: number }> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { data, error } = await db.rpc("correct_transaction", { p_id: id, p_amount: amount });
    if (error) throw new Error(`correct_transaction: ${error.message}`);
    return { balance: Number((data as { balance?: number })?.balance ?? 0) };
  });
}

export async function undoEntry(id: string): Promise<{ balance: number }> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { data, error } = await db.rpc("undo_transaction", { p_id: id });
    if (error) throw new Error(`undo_transaction: ${error.message}`);
    return { balance: Number((data as { balance?: number })?.balance ?? 0) };
  });
}

/** Adds a customer the shopkeeper typed in. Balance starts at zero. */
export async function insertCustomer(customer: Customer): Promise<void> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { error } = await db.from("customers").insert({
      id: customer.id,
      name: customer.name,
      name_hi: customer.nameHi,
      initials: customer.initials,
      locality: customer.locality,
      locality_hi: customer.localityHi,
      phone: customer.phone,
    });
    if (error) throw new Error(`insert customer: ${error.message}`);
  });
}

/* -------------------------------------------------------------------------- */
/* Billing: items, bills, stock                                                */
/* -------------------------------------------------------------------------- */

/** Loads the shelf and the bill book; seeds the demo items on first run. */
export async function loadBilling(): Promise<{ items: Item[]; bills: Bill[] }> {
  if (Date.now() < unavailableUntil) {
    throw new Error(`supabase unavailable (${lastFailure})`);
  }
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");

  return withCooldown(async () => {
    const [items, bills] = await Promise.all([
      db.from("items").select("*").order("name"),
      db.from("bills").select("*").order("number", { ascending: false }),
    ]);
    if (items.error) throw new Error(`items: ${items.error.message}`);
    if (bills.error) throw new Error(`bills: ${bills.error.message}`);

    const itemRows = (items.data ?? []) as ItemRow[];
    const billRows = (bills.data ?? []) as BillRow[];

    if (!itemRows.length) {
      const { error } = await db
        .from("items")
        .upsert(SEED_ITEMS.map(toItemRow), { onConflict: "id" });
      if (error) throw new Error(`seed items: ${error.message}`);
      return { items: SEED_ITEMS.map((item) => ({ ...item })), bills: [] };
    }

    return { items: itemRows.map(fromItemRow), bills: billRows.map(fromBillRow) };
  });
}

/** Saves an item the shopkeeper added or edited. */
export async function upsertItem(item: Item): Promise<void> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { error } = await db.from("items").upsert(toItemRow(item), { onConflict: "id" });
    if (error) throw new Error(`upsert item: ${error.message}`);
  });
}

/** Next bill number straight from the book, so two devices cannot collide. */
export async function nextBillNumberRemote(): Promise<number> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { data, error } = await db
      .from("bills")
      .select("number")
      .order("number", { ascending: false })
      .limit(1);
    if (error) throw new Error(`bills: ${error.message}`);
    const top = data?.[0]?.number;
    return (top ? Number(top) : 0) + 1;
  });
}

/**
 * Writes the bill, its stock deltas and — for udhaar bills — the khata row in
 * one `apply_bill` call, so a half-saved bill cannot exist. Stock arrives as
 * deltas (`{itemId, qty}` to subtract) so a stale client cannot clobber the
 * shelf's current counters.
 */
export async function writeBill(
  bill: Bill,
  stock: { itemId: string; qty: number }[],
  note: string,
): Promise<{ balance: number | null }> {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured");
  return withCooldown(async () => {
    const { data, error } = await db.rpc("apply_bill", {
      p_id: bill.id,
      p_number: bill.number,
      p_customer_id: bill.customerId,
      p_customer_name: bill.customerName,
      p_lines: bill.lines,
      p_subtotal: bill.subtotal,
      p_gst: bill.gst,
      p_total: bill.total,
      p_mode: bill.mode,
      p_created_at: bill.createdAt,
      p_note: note,
      p_transaction_id: bill.mode === "udhaar" ? (bill.transactionId ?? null) : null,
      p_stock: stock.map((entry) => ({ itemId: entry.itemId, qty: entry.qty })),
    });
    if (error) throw new Error(`apply_bill: ${error.message}`);
    const balance = (data as { balance?: number } | null)?.balance;
    return { balance: balance == null ? null : Number(balance) };
  });
}

/* -------------------------------------------------------------------------- */
/* Row mapping                                                                 */
/* -------------------------------------------------------------------------- */

type CustomerRow = {
  id: string;
  name: string;
  name_hi: string;
  initials: string;
  locality: string;
  locality_hi: string;
  phone: string;
};

type TransactionRow = {
  id: string;
  customer_id: string;
  amount: number;
  type: Transaction["type"];
  note: string;
  created_at: string;
};

function fromCustomerRow(row: CustomerRow): Customer {
  return {
    id: row.id,
    name: row.name,
    nameHi: row.name_hi,
    initials: row.initials,
    locality: row.locality,
    localityHi: row.locality_hi,
    phone: row.phone,
  };
}

function fromTransactionRow(row: TransactionRow): Transaction {
  return {
    id: row.id,
    customerId: row.customer_id,
    amount: row.amount,
    type: row.type,
    note: row.note,
    createdAt: row.created_at,
  };
}

type ItemRow = {
  id: string;
  name: string;
  unit: Item["unit"];
  price: number;
  stock: number;
  gst_rate: number;
  updated_at: string;
};

type BillRow = {
  id: string;
  number: number;
  customer_id: string | null;
  customer_name: string;
  lines: BillLine[];
  subtotal: number;
  gst: number;
  total: number;
  mode: Bill["mode"];
  transaction_id: string | null;
  created_at: string;
};

function toItemRow(item: Item) {
  return {
    id: item.id,
    name: item.name,
    unit: item.unit,
    price: item.price,
    stock: item.stock,
    gst_rate: item.gstRate,
    updated_at: item.updatedAt,
  };
}

function fromItemRow(row: ItemRow): Item {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    price: Number(row.price),
    stock: Number(row.stock),
    gstRate: row.gst_rate as Item["gstRate"],
    updatedAt: row.updated_at,
  };
}

function fromBillRow(row: BillRow): Bill {
  return {
    id: row.id,
    number: Number(row.number),
    customerId: row.customer_id,
    customerName: row.customer_name,
    lines: (row.lines ?? []) as BillLine[],
    subtotal: Number(row.subtotal),
    gst: Number(row.gst),
    total: Number(row.total),
    mode: row.mode,
    createdAt: row.created_at,
    transactionId: row.transaction_id,
  };
}

/** First run against an empty database: write the demo khata in one go. */
async function seedRemote(db: SupabaseClient): Promise<Ledger> {
  const seed = createSeedLedger();

  const { error: customerError } = await db.from("customers").upsert(
    seed.customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      name_hi: customer.nameHi,
      initials: customer.initials,
      locality: customer.locality,
      locality_hi: customer.localityHi,
      phone: customer.phone,
    })),
    { onConflict: "id" },
  );
  if (customerError) throw new Error(`seed customers: ${customerError.message}`);

  const { error: transactionError } = await db.from("transactions").upsert(
    seed.transactions.map((transaction) => ({
      id: transaction.id,
      customer_id: transaction.customerId,
      amount: transaction.amount,
      type: transaction.type,
      note: transaction.note,
      created_at: transaction.createdAt,
    })),
    { onConflict: "id" },
  );
  if (transactionError) throw new Error(`seed transactions: ${transactionError.message}`);

  const { error: balanceError } = await db.rpc("recompute_balances");
  if (balanceError) throw new Error(`recompute_balances: ${balanceError.message}`);

  return seed;
}
