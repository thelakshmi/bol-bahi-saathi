"use client";

import { Package, Pencil, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useLang } from "@/components/LanguageProvider";
import { GST_RATES, ITEM_UNITS, money, validateItemForm } from "@/lib/billing";
import type { ItemSaveInput } from "@/hooks/useBilling";
import type { GstRate, Item, ItemUnit } from "@/lib/types";

type Props = {
  open: boolean;
  items: Item[];
  onClose: () => void;
  onSave: (input: ItemSaveInput) => Promise<Item>;
};

const FIELD =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand/25";

const LABEL = "mb-1 block text-[11px] font-bold uppercase tracking-wide text-muted";

/** Bottom sheet: the shelf — add items, correct stock, see GST at a glance. */
export default function ItemsSheet({ open, items, onClose, onSave }: Props) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<ItemUnit>("pc");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [gstRate, setGstRate] = useState<GstRate>(0);

  useEffect(() => {
    if (open) {
      setError(null);
      setNotice(null);
    }
  }, [open]);

  if (!open) return null;

  function resetForm() {
    setEditingId(null);
    setName("");
    setUnit("pc");
    setPrice("");
    setStock("");
    setGstRate(0);
  }

  function startEdit(item: Item) {
    setEditingId(item.id);
    setName(item.name);
    setUnit(item.unit);
    setPrice(String(item.price));
    setStock(String(item.stock));
    setGstRate(item.gstRate);
    setError(null);
    setNotice(null);
  }

  async function submit() {
    const invalid = validateItemForm({ name, price, stock });
    if (invalid) return setError(t(invalid.key));
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await onSave({
        id: editingId ?? undefined,
        name: name.trim(),
        unit,
        price: Number(price),
        stock: Number(stock),
        gstRate,
      });
      setNotice(t("items.saved", { name: saved.name }));
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("items.errSave"));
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
        aria-label={t("items.title")}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] border-t border-line bg-canvas px-4 pb-6 pt-3 shadow-[0_-24px_60px_-30px_rgb(18_48_36_/_0.6)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden />

        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex-1 text-[15px] font-extrabold text-ink">
            <Package size={15} className="mr-1.5 inline align-[-3px] text-brand" />
            {t("items.title")}
          </h2>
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
        {notice && (
          <p className="mb-3 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-[12.5px] font-semibold text-brand">
            {notice}
          </p>
        )}

        <form
          className="mb-4 space-y-2.5 rounded-2xl border border-line bg-surface/60 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          noValidate
        >
          <div>
            <label className={LABEL} htmlFor="item-name">
              {t("items.name")}
            </label>
            <input
              id="item-name"
              className={FIELD}
              placeholder={t("items.namePh")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={LABEL} htmlFor="item-unit">
                {t("items.unit")}
              </label>
              <select
                id="item-unit"
                className={FIELD}
                value={unit}
                onChange={(event) => setUnit(event.target.value as ItemUnit)}
              >
                {ITEM_UNITS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="item-price">
                {t("items.price")}
              </label>
              <input
                id="item-price"
                className={FIELD}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                inputMode="decimal"
                placeholder="0"
              />
            </div>
            <div>
              <label className={LABEL} htmlFor="item-stock">
                {t("items.stock")}
              </label>
              <input
                id="item-stock"
                className={FIELD}
                value={stock}
                onChange={(event) => setStock(event.target.value)}
                inputMode="decimal"
                placeholder="0"
              />
            </div>
          </div>

          <div>
            <label className={LABEL} htmlFor="item-gst">
              {t("items.gst")}
            </label>
            <select
              id="item-gst"
              className={FIELD}
              value={gstRate}
              onChange={(event) => setGstRate(Number(event.target.value) as GstRate)}
            >
              {GST_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}%
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-brand px-4 py-3 text-[14.5px] font-bold text-[#F6F3EC] transition disabled:opacity-50"
          >
            {editingId ? t("items.save") : t("items.add")}
          </button>
        </form>

        {items.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">{t("items.empty")}</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  className="flex w-full items-start gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-ink">{item.name}</p>
                    <p className="text-[11.5px] text-muted">
                      {money(item.price)} / {item.unit} · {t("items.gst")} {item.gstRate}%
                    </p>
                    {item.stock <= 5 && (
                      <p className="text-[11.5px] font-semibold text-accent">
                        {t("items.low", { n: item.stock })}
                      </p>
                    )}
                  </div>
                  <span
                    className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-bold ${
                      item.stock <= 5 ? "bg-accent-soft text-[#92400E]" : "bg-brand-soft text-brand"
                    }`}
                  >
                    {item.stock} {item.unit}
                  </span>
                  <Pencil size={14} className="mt-1 shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
