import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";

import { useLang } from "@/components/LanguageProvider";
import { formatRupees } from "@/lib/format";

type Props = {
  outstanding: number;
  todayCredit: number;
  todayPayment: number;
};

/** Total pending udhaar + today's two cash-flow numbers, one glance. */
export default function SummaryCard({ outstanding, todayCredit, todayPayment }: Props) {
  const { t } = useLang();

  return (
    <section className="summary-card px-4 py-4" aria-label={t("summary.aria")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
            {t("summary.outstanding")}
          </p>
          <p className="balance-amount mt-1 text-[34px] font-extrabold leading-none">
            {formatRupees(outstanding)}
          </p>
        </div>
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-[#F6F3EC]">
          <Wallet size={20} strokeWidth={1.9} />
        </div>
      </div>

      <div className="summary-grid mt-4">
        <div className="summary-cell">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/60">
            <ArrowUpRight size={12} className="text-[#F0B36A]" /> {t("summary.todayCredit")}
          </p>
          <p className="balance-amount mt-0.5 text-[17px] font-bold">{formatRupees(todayCredit)}</p>
        </div>
        <div className="summary-cell">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/60">
            <ArrowDownLeft size={12} className="text-[#8FD3AE]" /> {t("summary.todayPayment")}
          </p>
          <p className="balance-amount mt-0.5 text-[17px] font-bold">
            {formatRupees(todayPayment)}
          </p>
        </div>
      </div>
    </section>
  );
}
