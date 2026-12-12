"use client";

import { NotebookPen, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useLang } from "@/components/LanguageProvider";
import type { Customer } from "@/lib/types";

type Props = {
  open: boolean;
  customers: Customer[];
  defaultCustomerId?: string;
  onClose: () => void;
  onAddCustomer: (input: { name: string; locality: string; phone: string }) => Promise<void>;
  onAddEntry: (input: {
    customerId: string;
    amount: number;
    type: "credit" | "payment";
    note: string;
  }) => Promise<void>;
};

const FIELD =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand/25";

/** Bottom sheet: add a customer, or write an udhaar/jama entry without voice. */
export default function AddSheet({
  open,
  customers,
  defaultCustomerId,
  onClose,
  onAddCustomer,
  onAddEntry,
}: Props) {
  const { t } = useLang();
  const [tab, setTab] = useState<"customer" | "entry">("customer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [locality, setLocality] = useState("");
  const [phone, setPhone] = useState("");

  const [customerId, setCustomerId] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"credit" | "payment">("credit");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setError(null);
      setTab(customers.length ? "entry" : "customer");
      setCustomerId(defaultCustomerId ?? "");
    }
  }, [open, defaultCustomerId, customers.length]);

  if (!open) return null;

  async function submitCustomer() {
    const trimmed = name.trim();
    if (!trimmed) return setError(t("add.errName"));
    if (phone.replace(/\D/g, "").length < 10) return setError(t("add.errPhone"));
    setBusy(true);
    setError(null);
    try {
      await onAddCustomer({ name: trimmed, locality: locality.trim(), phone: phone.trim() });
      setName("");
      setLocality("");
      setPhone("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("add.errSave"));
    } finally {
      setBusy(false);
    }
  }

  async function submitEntry() {
    const value = Math.round(Number(amount));
    if (!customerId) return setError(t("add.errCustomer"));
    if (!(value > 0)) return setError(t("add.errAmount"));
    setBusy(true);
    setError(null);
    try {
      await onAddEntry({
        customerId,
        amount: value,
        type,
        note: note.trim(),
      });
      setAmount("");
      setNote("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("add.errEntry"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-brand-deep/40" onClick={onClose} aria-hidden />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t("add.dialogAria")}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[80dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] border-t border-line bg-canvas px-4 pb-6 pt-3 shadow-[0_-24px_60px_-30px_rgb(18_48_36_/_0.6)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden />

        <div className="mb-3 flex items-center gap-2">
          <div className="flex flex-1 gap-1 rounded-full border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setTab("customer")}
              aria-pressed={tab === "customer"}
              className={`flex-1 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${
                tab === "customer" ? "bg-brand text-[#F6F3EC]" : "text-ink-soft"
              }`}
            >
              <UserPlus size={13} className="mr-1 inline align-[-2px]" />
              {t("add.tabCustomer")}
            </button>
            <button
              type="button"
              onClick={() => setTab("entry")}
              aria-pressed={tab === "entry"}
              className={`flex-1 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${
                tab === "entry" ? "bg-brand text-[#F6F3EC]" : "text-ink-soft"
              }`}
            >
              <NotebookPen size={13} className="mr-1 inline align-[-2px]" />
              {t("add.tabEntry")}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("add.close")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft"
          >
            <X size={15} />
          </button>
        </div>

        {error && (
          <p className="mb-3 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2 text-[12.5px] text-[#92400E]">
            {error}
          </p>
        )}

        {tab === "customer" ? (
          <form
            className="space-y-2.5"
            onSubmit={(event) => {
              event.preventDefault();
              void submitCustomer();
            }}
          >
            <input
              className={FIELD}
              placeholder={t("add.namePh")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
            />
            <input
              className={FIELD}
              placeholder={t("add.localityPh")}
              value={locality}
              onChange={(event) => setLocality(event.target.value)}
              autoComplete="off"
            />
            <input
              className={FIELD}
              placeholder={t("add.phonePh")}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              autoComplete="tel"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-brand px-4 py-3 text-[14.5px] font-bold text-[#F6F3EC] transition disabled:opacity-50"
            >
              {busy ? t("add.opening") : t("add.openKhata")}
            </button>
          </form>
        ) : (
          <form
            className="space-y-2.5"
            onSubmit={(event) => {
              event.preventDefault();
              void submitEntry();
            }}
          >
            <select
              className={FIELD}
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              aria-label={t("add.pickCustomer")}
            >
              <option value="">{t("add.pickCustomer")}</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                  {customer.locality ? ` · ${customer.locality}` : ""}
                </option>
              ))}
            </select>

            <input
              className={FIELD}
              placeholder={t("add.amountPh")}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="numeric"
            />

            <div className="flex gap-2">
              {(["credit", "payment"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setType(value)}
                  aria-pressed={type === value}
                  className={`flex-1 rounded-xl border px-3 py-2.5 text-[13.5px] font-bold transition ${
                    type === value
                      ? value === "credit"
                        ? "border-accent bg-accent-soft text-[#92400E]"
                        : "border-brand bg-brand-soft text-brand"
                      : "border-line bg-surface text-muted"
                  }`}
                >
                  {value === "credit" ? t("add.typeCredit") : t("add.typePayment")}
                </button>
              ))}
            </div>

            <input
              className={FIELD}
              placeholder={t("add.notePh")}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-brand px-4 py-3 text-[14.5px] font-bold text-[#F6F3EC] transition disabled:opacity-50"
            >
              {busy ? t("add.writing") : t("add.submitEntry")}
            </button>
          </form>
        )}
      </section>
    </>
  );
}
