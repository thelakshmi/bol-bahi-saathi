"use client";

import { useCallback, useEffect, useState } from "react";

import { useLang } from "@/components/LanguageProvider";
import type { StringKey } from "@/lib/i18n";
import { SEED_ITEMS } from "@/lib/seed";
import type {
  Bill,
  BillLine,
  BillMode,
  Item,
  ItemUnit,
  GstRate,
  StorageProvider,
} from "@/lib/types";

/**
 * Billing slice: the shelf (items + stock) and the bill book.
 *
 * State lives here but is routed through DukaanApp (per the prototype
 * architecture) — the app owns the khata too, and udhaar bills write rows into
 * it. Like the ledger, everything is mirrored into `localStorage` as a
 * demo-scoped shadow that takes over whenever the server reports `local`.
 */

const BILLING_KEY = "dukaan-saathi-billing-v1";

type Shadow = { items: Item[]; bills: Bill[] };

function readShadow(): Shadow | null {
  try {
    const raw = window.localStorage.getItem(BILLING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Shadow>;
    if (!Array.isArray(parsed.items) || !Array.isArray(parsed.bills)) return null;
    return { items: parsed.items, bills: parsed.bills };
  } catch {
    return null;
  }
}

export type ItemSaveInput = {
  id?: string;
  name: string;
  unit: ItemUnit;
  price: number;
  stock: number;
  gstRate: GstRate;
};

export type BillDraft = {
  customerId: string | null;
  customerName: string;
  lines: BillLine[];
  mode: BillMode;
};

type BillResponse = {
  ok: boolean;
  storage?: StorageProvider;
  bill?: Bill;
  error?: string;
};

type UseBillingResult = {
  ready: boolean;
  storage: StorageProvider;
  items: Item[];
  bills: Bill[];
  /** Validates against the server, then upserts into state + shadow. */
  saveItem: (input: ItemSaveInput) => Promise<Item>;
  /** Applies a bill the caller just persisted (state + shadow). */
  commitBill: (bill: Bill, itemsAfter: Item[]) => void;
};

export function useBilling(): UseBillingResult {
  const { t } = useLang();
  const [ready, setReady] = useState(false);
  const [storage, setStorage] = useState<StorageProvider>("local");
  const [items, setItems] = useState<Item[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch("/api/billing");
        const data = (await response.json()) as {
          storage: StorageProvider;
          items: Item[];
          bills: Bill[];
        };
        if (cancelled) return;

        setStorage(data.storage);
        if (data.storage === "supabase") {
          // The database is the source of truth; the shadow only catches up.
          setItems(data.items);
          setBills(data.bills);
        } else {
          const shadow = readShadow();
          setItems(shadow?.items ?? data.items);
          setBills(shadow?.bills ?? data.bills);
        }
      } catch {
        if (!cancelled) {
          const shadow = readShadow();
          setItems(shadow?.items ?? SEED_ITEMS);
          setBills(shadow?.bills ?? []);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Demo-scoped shadow copy, kept fresh even while Supabase is the truth —
  // it is what takes over when the database is unreachable. Guarded by
  // `ready` so the empty first render cannot clobber an existing copy.
  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(BILLING_KEY, JSON.stringify({ items, bills }));
    } catch {
      // Private mode: the in-memory shelf still works.
    }
  }, [ready, items, bills]);

  const saveItem = useCallback(
    async (input: ItemSaveInput): Promise<Item> => {
      const response = await fetch("/api/billing/item", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: input }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok: boolean;
        item?: Item;
        error?: string;
      };
      if (!data.ok || !data.item) throw new Error(t((data.error ?? "items.errSave") as StringKey));

      const saved = data.item;
      setItems((current) => {
        const index = current.findIndex((item) => item.id === saved.id);
        if (index === -1) return [...current, saved].sort((a, b) => a.name.localeCompare(b.name));
        const next = [...current];
        next[index] = saved;
        return next;
      });
      return saved;
    },
    [t],
  );

  const commitBill = useCallback((bill: Bill, itemsAfter: Item[]) => {
    setItems(itemsAfter);
    setBills((current) => [bill, ...current.filter((item) => item.id !== bill.id)]);
  }, []);

  return { ready, storage, items, bills, saveItem, commitBill };
}
