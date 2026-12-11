import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabaseKey } from "@/lib/env";
import { createSeedLedger } from "@/lib/seed";
import type { Customer, Ledger, StorageProvider, Transaction } from "@/lib/types";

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
