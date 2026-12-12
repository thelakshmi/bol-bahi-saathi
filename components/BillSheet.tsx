"use client";

import { MessageCircle, Minus, Plus, Receipt, Search, Share2, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useLang } from "@/components/LanguageProvider";
import type { BillDraft } from "@/hooks/useBilling";
import {
  billMessage,
  billNumberLabel,
  billTotals,
  gstSplit,
  lineTotal,
  money,
  qtyStep,
  round2,
  validateBill,
  whatsappUrl,
} from "@/lib/billing";
import { dateTimeLabel, SHOP_NAME } from "@/lib/format";
import type { Bill, BillLine, BillMode, Customer, Item } from "@/lib/types";

type Props = {
  open: boolean;
  items: Item[];
  bills: Bill[];
  customers: Customer[];
  onClose: () => void;
  onCreateBill: (draft: BillDraft) => Promise<Bill>;
};

const FIELD =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand/25";

const TOTAL_ROW = "flex items-center justify-between py-0.5 text-[13px] text-ink-soft";

/** Bottom sheet: build a GST bill from the shelf, then send it on WhatsApp. */
export default function BillSheet({ open, items, bills, customers, onClose, onCreateBill }: Props) {
  const { lang, t } = useLang();
  const [tab, setTab] = useState<"new" | "history">("new");
  const [view, setView] = useState<"build" | "receipt">("build");
  const [receipt, setReceipt] = useState<Bill | null>(null);
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<BillLine[]>([]);
  const [rateText, setRateText] = useState<Record<string, string>>({});
  const [customerId, setCustomerId] = useState("");
  const [mode, setMode] = useState<BillMode>("cash");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    if (open) {
      setTab("new");
      setView("build");
      setReceipt(null);
      setSearch("");
      setLines([]);
      setRateText({});
      setCustomerId("");
      setMode("cash");
      setError(null);
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const totals = useMemo(() => billTotals(lines), [lines]);
  const split = gstSplit(totals.gst);
  const customer = customers.find((item) => item.id === customerId) ?? null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => item.name.toLowerCase().includes(query));
  }, [items, search]);

  if (!open) return null;

  function stepOf(itemId: string) {
    return qtyStep(items.find((item) => item.id === itemId)?.unit ?? "pc");
  }

  function addItem(item: Item) {
    setError(null);
    setLines((current) => {
      const index = current.findIndex((line) => line.itemId === item.id);
      if (index === -1) {
        return [
          ...current,
          { itemId: item.id, name: item.name, qty: 1, rate: item.price, gstRate: item.gstRate },
        ];
      }
      const existing = current[index];
      if (!existing) return current;
      const next = [...current];
      next[index] = { ...existing, qty: round2(existing.qty + qtyStep(item.unit)) };
      return next;
    });
  }

  function changeQty(itemId: string, direction: 1 | -1) {
    const step = stepOf(itemId);
    setLines((current) =>
      current.map((line) =>
        line.itemId === itemId
          ? { ...line, qty: Math.max(step, round2(line.qty + direction * step)) }
          : line,
      ),
    );
  }

  function changeRate(itemId: string, text: string) {
    const value = Number(text);
    setRateText((current) => ({ ...current, [itemId]: text }));
    setLines((current) =>
      current.map((line) =>
        line.itemId === itemId
          ? { ...line, rate: Number.isFinite(value) && value >= 0 ? value : 0 }
          : line,
      ),
    );
  }

  function removeLine(itemId: string) {
    setLines((current) => current.filter((line) => line.itemId !== itemId));
    setRateText((current) => {
      const next = { ...current };
      delete next[itemId];
      return next;
    });
  }

  async function create() {
    const validation = validateBill({ lines, mode, customerId: customerId || null });
    if (validation) return setError(t(validation.key));
    setBusy(true);
    setError(null);
    try {
      const bill = await onCreateBill({
        customerId: customerId || null,
        customerName: customer?.name ?? "",
        lines,
        mode,
      });
      setReceipt(bill);
      setView("receipt");
      setLines([]);
      setRateText({});
      setSearch("");
      setCustomerId("");
      setMode("cash");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("bill.errSave"));
    } finally {
      setBusy(false);
    }
  }

  function openReceipt(bill: Bill) {
    setReceipt(bill);
    setView("receipt");
    setError(null);
  }

  function shareReceipt() {
    if (!receipt) return;
    void navigator
      .share?.({ text: billMessage(receipt, { shopName: SHOP_NAME, lang }) })
      .catch(() => undefined);
  }

  function sendReceiptOnWhatsApp() {
    if (!receipt) return;
    const phone = customers.find((item) => item.id === receipt.customerId)?.phone ?? "";
    if (!phone) return;
    const text = billMessage(receipt, { shopName: SHOP_NAME, lang });
    window.open(whatsappUrl(phone, text), "_blank", "noopener,noreferrer");
  }

  const receiptCustomer = receipt
    ? (customers.find((item) => item.id === receipt.customerId) ?? null)
    : null;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-brand-deep/40" onClick={onClose} aria-hidden />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t("bill.title")}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] border-t border-line bg-canvas px-4 pb-6 pt-3 shadow-[0_-24px_60px_-30px_rgb(18_48_36_/_0.6)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden />

        <div className="mb-3 flex items-center gap-2">
          <div className="flex flex-1 gap-1 rounded-full border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => {
                setTab("new");
                setView("build");
              }}
              aria-pressed={tab === "new"}
              className={`flex-1 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${
                tab === "new" ? "bg-brand text-[#F6F3EC]" : "text-ink-soft"
              }`}
            >
              <Receipt size={13} className="mr-1 inline align-[-2px]" />
              {t("bill.newTab")}
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              aria-pressed={tab === "history"}
              className={`flex-1 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${
                tab === "history" ? "bg-brand text-[#F6F3EC]" : "text-ink-soft"
              }`}
            >
              {t("bill.history")}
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
          <p className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[12.5px] text-danger">
            {error}
          </p>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Receipt: shown after creating a bill, or when re-opening history  */}
        {/* ---------------------------------------------------------------- */}
        {view === "receipt" && receipt ? (
          <div className="space-y-3">
            <div className="rounded-2xl border border-line bg-surface p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[15px] font-extrabold tracking-wide text-ink">
                    {billNumberLabel(receipt.number)}
                  </p>
                  <p className="text-[11.5px] text-muted">{SHOP_NAME}</p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    receipt.mode === "udhaar"
                      ? "bg-accent-soft text-[#92400E]"
                      : "bg-brand-soft text-brand"
                  }`}
                >
                  {receipt.mode === "udhaar" ? t("bill.udhaar") : t("bill.paid")}
                </span>
              </div>

              <p className="mt-1 text-[12px] text-ink-soft">
                {receipt.customerName || t("bill.cashCustomer")} ·{" "}
                {dateTimeLabel(receipt.createdAt, lang)}
              </p>

              <div className="mt-2.5 space-y-1 border-t border-dashed border-line pt-2.5">
                {receipt.lines.map((line) => (
                  <div key={line.itemId} className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
                      {line.qty} × {line.name}
                      <span className="text-muted"> @ {money(line.rate)}</span>
                    </p>
                    <p className="shrink-0 text-[12.5px] font-semibold text-ink">
                      {money(lineTotal(line))}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-2 border-t border-dashed border-line pt-1.5">
                <div className={TOTAL_ROW}>
                  <span>{t("bill.subtotal")}</span>
                  <span>{money(receipt.subtotal)}</span>
                </div>
                <div className={TOTAL_ROW}>
                  <span>
                    {t("bill.cgst")} + {t("bill.sgst")}
                  </span>
                  <span>
                    {money(gstSplit(receipt.gst).cgst)} + {money(gstSplit(receipt.gst).sgst)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between border-t border-line pt-1.5 text-[15px] font-extrabold text-ink">
                  <span>{t("bill.total")}</span>
                  <span>{money(receipt.total)}</span>
                </div>
                <p className="mt-1 text-right text-[12px] font-semibold text-ink-soft">
                  {receipt.mode === "udhaar"
                    ? `${t("bill.udhaar")}: ${money(receipt.total)} ${t("bill.due")}`
                    : `${t("bill.paidBy")} ${
                        receipt.mode === "cash" ? t("bill.cash") : t("bill.upi")
                      }`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {receiptCustomer?.phone && (
                <button
                  type="button"
                  onClick={sendReceiptOnWhatsApp}
                  className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-[14px] font-bold text-[#F6F3EC] transition active:scale-[0.99]"
                >
                  <MessageCircle size={16} />
                  {t("bill.send")}
                </button>
              )}
              {canShare && (
                <button
                  type="button"
                  onClick={shareReceipt}
                  className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13.5px] font-bold text-ink transition active:scale-[0.99]"
                >
                  <Share2 size={15} />
                  {t("bill.share")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setView("build");
                  setReceipt(null);
                  setTab("new");
                }}
                className={`${
                  canShare ? "" : "col-span-2"
                } flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13.5px] font-bold text-ink transition active:scale-[0.99]`}
              >
                <Receipt size={15} className="text-accent" />
                {t("bill.again")}
              </button>
            </div>
          </div>
        ) : tab === "history" ? (
          /* ------------------------------------------------------------ */
          /* History                                                       */
          /* ------------------------------------------------------------ */
          bills.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">{t("bill.historyEmpty")}</p>
          ) : (
            <ul className="space-y-2">
              {bills.map((bill) => (
                <li key={bill.id}>
                  <button
                    type="button"
                    onClick={() => openReceipt(bill)}
                    className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-bold text-ink">
                        {billNumberLabel(bill.number)}
                        <span className="ml-2 font-normal text-muted">
                          {bill.customerName || t("bill.cashCustomer")}
                        </span>
                      </p>
                      <p className="text-[11.5px] text-muted">
                        {dateTimeLabel(bill.createdAt, lang)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        bill.mode === "udhaar"
                          ? "bg-accent-soft text-[#92400E]"
                          : "bg-brand-soft text-brand"
                      }`}
                    >
                      {bill.mode === "udhaar" ? t("bill.udhaar") : t("bill.paid")}
                    </span>
                    <span className="shrink-0 text-[13.5px] font-extrabold text-ink">
                      {money(bill.total)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : (
          /* ------------------------------------------------------------ */
          /* Build: pick items, quantities, GST, payment mode              */
          /* ------------------------------------------------------------ */
          <div className="space-y-3">
            <select
              className={FIELD}
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              aria-label={t("bill.customer")}
            >
              <option value="">{t("bill.cashCustomer")}</option>
              {customers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.locality ? ` · ${item.locality}` : ""}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                className={`${FIELD} pl-9`}
                placeholder={t("bill.searchPh")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={t("bill.searchPh")}
                autoComplete="off"
              />
            </div>

            <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
              {filtered.length === 0 && (
                <li className="py-2 text-center text-[12.5px] text-muted">{t("bill.noMatch")}</li>
              )}
              {filtered.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => addItem(item)}
                    className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left transition active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{item.name}</p>
                      <p className="text-[11px] text-muted">
                        {money(item.price)} / {item.unit} · {item.gstRate}% · {item.stock}{" "}
                        {t("items.stock").toLowerCase()}
                      </p>
                    </div>
                    <Plus size={15} className="shrink-0 text-brand" />
                  </button>
                </li>
              ))}
            </ul>

            {lines.length === 0 ? (
              <p className="py-2 text-center text-[12.5px] text-muted">{t("bill.empty")}</p>
            ) : (
              <ul className="space-y-2">
                {lines.map((line) => (
                  <li
                    key={line.itemId}
                    className="rounded-xl border border-line bg-surface px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">
                        {line.name}
                      </p>
                      <p className="shrink-0 text-[13.5px] font-extrabold text-ink">
                        {money(lineTotal(line))}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.itemId)}
                        aria-label={`${t("bill.remove")} — ${line.name}`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted transition hover:text-danger"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => changeQty(line.itemId, -1)}
                        aria-label={`${t("bill.dec")} — ${line.name}`}
                        className="grid h-7 w-7 place-items-center rounded-full border border-line bg-canvas text-ink-soft"
                      >
                        <Minus size={13} />
                      </button>
                      <span className="w-12 text-center text-[13px] font-bold text-ink">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQty(line.itemId, 1)}
                        aria-label={`${t("bill.inc")} — ${line.name}`}
                        className="grid h-7 w-7 place-items-center rounded-full border border-line bg-canvas text-ink-soft"
                      >
                        <Plus size={13} />
                      </button>
                      <label className="sr-only" htmlFor={`rate-${line.itemId}`}>
                        {t("bill.rate")} — {line.name}
                      </label>
                      <div className="flex flex-1 items-center gap-1 rounded-lg border border-line bg-canvas px-2">
                        <span className="text-[11.5px] text-muted">₹</span>
                        <input
                          id={`rate-${line.itemId}`}
                          className="w-full bg-transparent py-1 text-right text-[13px] font-semibold text-ink focus:outline-none"
                          value={rateText[line.itemId] ?? String(line.rate)}
                          onChange={(event) => changeRate(line.itemId, event.target.value)}
                          inputMode="decimal"
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right text-[11.5px] font-bold text-muted">
                        {line.gstRate}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="rounded-xl border border-line bg-surface/70 px-3 py-2">
              <div className={TOTAL_ROW}>
                <span>{t("bill.subtotal")}</span>
                <span>{money(totals.subtotal)}</span>
              </div>
              <div className={TOTAL_ROW}>
                <span>{t("bill.cgst")}</span>
                <span>{money(split.cgst)}</span>
              </div>
              <div className={TOTAL_ROW}>
                <span>{t("bill.sgst")}</span>
                <span>{money(split.sgst)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-line pt-1.5 text-[15px] font-extrabold text-ink">
                <span>{t("bill.total")}</span>
                <span>{money(totals.total)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              {(["cash", "upi", "udhaar"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMode(value)}
                  aria-pressed={mode === value}
                  className={`flex-1 rounded-xl border px-3 py-2.5 text-[13.5px] font-bold transition ${
                    mode === value
                      ? value === "udhaar"
                        ? "border-accent bg-accent-soft text-[#92400E]"
                        : "border-brand bg-brand-soft text-brand"
                      : "border-line bg-surface text-muted"
                  }`}
                >
                  {value === "cash"
                    ? t("bill.cash")
                    : value === "upi"
                      ? t("bill.upi")
                      : t("bill.udhaar")}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void create()}
              disabled={busy}
              className="w-full rounded-xl bg-brand px-4 py-3.5 text-[15px] font-extrabold text-[#F6F3EC] transition active:scale-[0.99] disabled:opacity-50"
            >
              {busy ? t("bill.creating") : t("bill.create")}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
