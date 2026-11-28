"use client";

import { ChevronDown, Clock3, MapPin, MessageCircle } from "lucide-react";
import { useState } from "react";

import { dateTimeLabel, formatRupees, relativeLabel } from "@/lib/format";
import { whatsappReminder } from "@/lib/ledger";
import type { Customer, Transaction } from "@/lib/types";

const AVATAR_TONES = [
  "bg-[#E6EFE9] text-brand",
  "bg-[#FDF2E3] text-[#92400E]",
  "bg-[#FCE7F3] text-[#9D174D]",
  "bg-[#E0F2FE] text-[#075985]",
];

function toneFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

type Props = {
  customer: Customer;
  balance: number;
  transactions: Transaction[];
};

/** One khata row: name, locality, last activity, balance and a WhatsApp nudge. */
export default function KhataCard({ customer, balance, transactions }: Props) {
  const [open, setOpen] = useState(false);
  const mine = transactions
    .filter((transaction) => transaction.customerId === customer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = mine[0];

  return (
    <article className="khata-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-3.5 py-3.5 text-left"
      >
        <span className={`avatar ${toneFor(customer.id)}`} aria-hidden>
          {customer.initials}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <strong className="truncate text-[14.5px] font-bold text-ink">{customer.name}</strong>
            <span className="locality-tag shrink-0">
              <MapPin size={10} strokeWidth={2.6} />
              {customer.locality}
            </span>
          </span>

          <span className="mt-1 flex items-center gap-1.5 text-[11.5px] text-muted">
            <Clock3 size={11} />
            {latest ? relativeLabel(latest.createdAt) : "no entries"}
            <span aria-hidden>·</span>
            {mine.length} {mine.length === 1 ? "entry" : "entries"}
          </span>
        </span>

        <span className="flex flex-col items-end gap-1">
          <span className="balance-amount text-[17px] font-extrabold text-ink">
            {formatRupees(balance)}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
            {balance > 0 ? "baaki" : "clear"}
          </span>
        </span>

        <ChevronDown
          size={16}
          className={`mt-1 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`}
        />
      </button>

      <div className="flex items-center gap-2 border-t border-line/70 px-3.5 py-2.5">
        <a
          href={whatsappReminder(customer, balance)}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
            balance > 0 ? "bg-brand text-[#F6F3EC]" : "border border-line bg-surface-alt text-muted"
          }`}
        >
          <MessageCircle size={13} strokeWidth={2.3} />
          {balance > 0 ? "WhatsApp reminder" : "Send thanks"}
        </a>

        <a
          href={`tel:+${customer.phone}`}
          className="ml-auto text-[12px] font-medium text-muted underline decoration-line underline-offset-4"
        >
          +{customer.phone.slice(0, 2)} {customer.phone.slice(2, 7)} {customer.phone.slice(7)}
        </a>
      </div>

      {open && (
        <div className="border-t border-line/70 bg-canvas px-3.5 py-3">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
            Recent entries
          </p>
          <ul className="space-y-2">
            {mine.slice(0, 5).map((transaction) => (
              <li
                key={transaction.id}
                className="flex items-center justify-between gap-3 text-[12.5px]"
              >
                <span className="min-w-0 truncate text-ink-soft">
                  {transaction.note} <span className="text-muted">·</span>{" "}
                  <span className="text-muted">{dateTimeLabel(transaction.createdAt)}</span>
                </span>
                <span
                  className={`balance-amount shrink-0 font-bold ${
                    transaction.type === "credit" ? "text-accent" : "text-success"
                  }`}
                >
                  {transaction.type === "credit" ? "+" : "−"}
                  {formatRupees(transaction.amount)}
                </span>
              </li>
            ))}
            {!mine.length && <li className="text-[12.5px] text-muted">Abhi koi entry nahi.</li>}
          </ul>
        </div>
      )}
    </article>
  );
}
