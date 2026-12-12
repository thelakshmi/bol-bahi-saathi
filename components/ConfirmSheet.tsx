"use client";

import { CheckCircle2, Undo2 } from "lucide-react";

import { useLang } from "@/components/LanguageProvider";
import { formatRupees } from "@/lib/format";
import type { Transaction } from "@/lib/types";

type Props = {
  transaction: Transaction;
  customerName: string;
  balance: number | null;
  secondsLeft: number;
  onUndo: () => void;
};

/** Confirmation toast with a 10-second undo window. */
export default function ConfirmSheet({
  transaction,
  customerName,
  balance,
  secondsLeft,
  onUndo,
}: Props) {
  const { t } = useLang();
  const isCredit = transaction.type === "credit";

  return (
    <section className="confirm-sheet px-3.5 py-3" aria-live="polite">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
          <CheckCircle2 size={17} strokeWidth={2.2} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold leading-tight text-ink">
            {isCredit ? t("confirm.credit") : t("confirm.payment")} ·{" "}
            <span className="balance-amount text-accent">{formatRupees(transaction.amount)}</span>
          </p>
          <p className="truncate text-[11.5px] leading-tight text-muted">
            {customerName}
            {balance !== null
              ? ` · ${t("confirm.balance", { amount: formatRupees(balance) })}`
              : ""}{" "}
            · {transaction.note}
          </p>
        </div>

        <button
          type="button"
          onClick={onUndo}
          disabled={secondsLeft <= 0}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-2 text-[12px] font-bold text-danger transition disabled:opacity-40"
        >
          <Undo2 size={13} strokeWidth={2.4} />
          {t("common.undo")} {secondsLeft > 0 ? `${secondsLeft}s` : ""}
        </button>
      </div>

      <div className="undo-track mt-2.5">
        <span key={transaction.id} style={{ animationDuration: "10s" }} />
      </div>
    </section>
  );
}
