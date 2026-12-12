"use client";

import { Package, Receipt } from "lucide-react";

import { useLang } from "@/components/LanguageProvider";

type Props = {
  onNewBill: () => void;
  onItems: () => void;
};

/** Two one-tap doors into billing: the bill builder and the shelf. */
export default function QuickActions({ onNewBill, onItems }: Props) {
  const { t } = useLang();

  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={onNewBill}
        className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-3 text-[13.5px] font-bold text-ink transition active:scale-[0.98]"
      >
        <Receipt size={16} className="text-accent" />
        {t("quick.bill")}
      </button>
      <button
        type="button"
        onClick={onItems}
        className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-3 text-[13.5px] font-bold text-ink transition active:scale-[0.98]"
      >
        <Package size={16} className="text-brand" />
        {t("quick.items")}
      </button>
    </div>
  );
}
