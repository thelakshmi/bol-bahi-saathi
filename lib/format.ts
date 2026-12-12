/** Formatting helpers shared by the UI and the spoken replies. */

import { DEFAULT_LANG, LOCALE, t, type Lang } from "@/lib/i18n";

export const IST = "Asia/Kolkata";

/** The shop this prototype is built for — printed on receipts and replies. */
export const SHOP_NAME = "Raju Kirana Store";

export function formatRupees(amount: number) {
  return `₹${Math.abs(Math.round(amount)).toLocaleString("en-IN")}`;
}

/** Spoken form used inside Saathi's replies: "1,490 rupaye" / "1,490 ರೂಪಾಯಿ". */
export function spokenRupees(amount: number, lang: Lang = DEFAULT_LANG) {
  const value = Math.abs(Math.round(amount)).toLocaleString("en-IN");
  switch (lang) {
    case "en":
      return `${value} rupees`;
    case "kn":
      return `${value} ರೂಪಾಯಿ`;
    default:
      return `${value} rupaye`;
  }
}

/** `YYYY-MM-DD` for an instant, in the shop's timezone. */
export function dayKey(date: Date | string = new Date()) {
  const iso = typeof date === "string" ? date : date.toISOString();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function isToday(iso: string) {
  return dayKey(iso) === dayKey(new Date());
}

/** "10:56" in IST. */
export function timeLabel(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** "28 Nov, 10:56" for an older entry, localized for Today/Yesterday. */
export function dateTimeLabel(iso: string, lang: Lang = DEFAULT_LANG) {
  const date = new Date(iso);
  if (isToday(iso)) return t(lang, "dt.today", { time: timeLabel(iso) });
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(iso) === dayKey(yesterday)) return t(lang, "dt.yesterday", { time: timeLabel(iso) });
  return `${new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: IST,
    day: "numeric",
    month: "short",
  }).format(date)}, ${timeLabel(iso)}`;
}

/** Rough "5m ago" label for the khata list. */
export function relativeLabel(iso: string, lang: Lang = DEFAULT_LANG) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return t(lang, "rel.now");
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return t(lang, "rel.m", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(lang, "rel.h", { n: hours });
  const days = Math.floor(hours / 24);
  return t(lang, "rel.d", { n: days });
}
