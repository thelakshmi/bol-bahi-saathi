/** Formatting helpers shared by the UI and the spoken replies. */

export const IST = "Asia/Kolkata";

export function formatRupees(amount: number) {
  return `₹${Math.abs(Math.round(amount)).toLocaleString("en-IN")}`;
}

/** Spoken form used inside Saathi's replies: "1,490 rupaye". */
export function spokenRupees(amount: number) {
  return `${Math.abs(Math.round(amount)).toLocaleString("en-IN")} rupaye`;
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

/** "28 Nov, 10:56" for an older entry. */
export function dateTimeLabel(iso: string) {
  const date = new Date(iso);
  if (isToday(iso)) return `Today, ${timeLabel(iso)}`;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(iso) === dayKey(yesterday)) return `Yesterday, ${timeLabel(iso)}`;
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: IST,
    day: "numeric",
    month: "short",
  }).format(date)}, ${timeLabel(iso)}`;
}

/** Rough "2h ago" label for the khata list. */
export function relativeLabel(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "abhi";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
