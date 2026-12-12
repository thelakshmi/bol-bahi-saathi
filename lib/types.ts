/**
 * Dukaan Saathi — shared domain types.
 *
 * These shapes are the contract between the browser, the API routes and the
 * Supabase tables. Keep them framework free so the pure helpers stay testable.
 */

export type TransactionType = "credit" | "payment";

export type Customer = {
  id: string;
  /** Display name in Latin script, e.g. "Ramesh Patil". */
  name: string;
  /** Devanagari form so "रमेश" from a Hindi transcript still matches. */
  nameHi: string;
  initials: string;
  /** Locality / mohalla tag, e.g. "Shivaji Nagar". */
  locality: string;
  /** Devanagari locality, e.g. "शिवाजी नगर". */
  localityHi: string;
  /** Full phone number without the leading +, e.g. "919876543210". */
  phone: string;
};

export type Transaction = {
  id: string;
  customerId: string;
  /** Positive integer rupees. */
  amount: number;
  type: TransactionType;
  note: string;
  /** ISO-8601 instant. */
  createdAt: string;
};

export type Ledger = {
  customers: Customer[];
  transactions: Transaction[];
};

/* -------------------------------------------------------------------------- */
/* Voice pipeline                                                              */
/* -------------------------------------------------------------------------- */

export type IntentAction =
  | "ADD_UDHAAR"
  | "RECEIVE_PAYMENT"
  | "CORRECT_ENTRY"
  | "QUERY_SUMMARY"
  | "NEEDS_CLARIFICATION"
  | "RETRY";

export type IntentStatus = "OK" | "NEEDS_CLARIFICATION" | "RETRY";

export type QueryTopic =
  | "today_credit"
  | "today_collection"
  | "outstanding"
  | "customer_count"
  | "customer_balance"
  | "overview";

/** What the intent parser (LLM or local fallback) concluded. */
export type ParsedIntent = {
  action: IntentAction;
  status: IntentStatus;
  amount?: number | null;
  customerId?: string | null;
  /** Customer ids sharing the spoken first name, for NEEDS_CLARIFICATION. */
  candidates?: string[];
  /** Amount the speaker retracted mid-sentence ("340 ... nahi, 430"). */
  correctedFrom?: number | null;
  /** Short pill shown in the live transcript card, e.g. "Self-Corrected → ₹430". */
  badge: string;
  query?: QueryTopic | null;
  /** Hindi/Hinglish question to ask back on NEEDS_CLARIFICATION. */
  question?: string | null;
};

export type SttProvider = "sarvam" | "groq" | "client" | "none";
export type IntentProvider = "groq" | "local";
export type TtsProvider = "sarvam" | "browser" | "none";
export type StorageProvider = "supabase" | "local";
/** Where accounts live: Supabase Auth, or browser-local demo accounts. */
export type AuthMode = StorageProvider;

export type VoiceTimings = {
  stt: number;
  intent: number;
  tts: number;
  total: number;
};

export type VoiceResponse = {
  ok: boolean;
  transcript: string;
  /** Which engine produced the transcript. */
  sttProvider?: SttProvider;
  /** Set when STT could not run at all (missing keys / provider error). */
  sttNeedsClientRetry?: boolean;
  sttError?: string;
  intent: ParsedIntent;
  intentProvider: IntentProvider;
  /** Natural Hinglish confirmation Saathi says back. */
  reply: string;
  /** The row that was written (or updated) by this utterance. */
  transaction?: Transaction | null;
  /** Balance of the affected customer after the write. */
  balance?: number | null;
  storage: StorageProvider;
  /** Supabase is the source of truth when configured; otherwise the client keeps state. */
  ledger?: Ledger;
  audio?: { provider: TtsProvider; mime: string; base64: string } | null;
  timings: VoiceTimings;
};

export type Capabilities = {
  storage: StorageProvider;
  /** supabase → server-mediated email login; local → browser accounts. */
  auth: AuthMode;
  stt: SttProvider[];
  intent: IntentProvider;
  tts: TtsProvider;
  /** Browser SpeechRecognition availability is detected client-side. */
  model: { stt: string; intent: string; tts: string };
};

/* -------------------------------------------------------------------------- */
/* Billing: items, stock, GST bills                                            */
/* -------------------------------------------------------------------------- */

/** GST slabs a kirana shelf actually moves through. */
export type GstRate = 0 | 5 | 12 | 18;

export type ItemUnit = "kg" | "g" | "l" | "ml" | "pc" | "pkt" | "dozen";

export type Item = {
  id: string;
  name: string;
  unit: ItemUnit;
  /** Selling price per unit in rupees, GST charged on top. */
  price: number;
  /** Units left in the shop. */
  stock: number;
  gstRate: GstRate;
  updatedAt: string;
};

export type BillLine = {
  itemId: string;
  name: string;
  qty: number;
  rate: number;
  gstRate: GstRate;
};

export type BillMode = "cash" | "upi" | "udhaar";

export type Bill = {
  id: string;
  /** Human number; shown as INV-0007. */
  number: number;
  /** Null for walk-in cash customers. */
  customerId: string | null;
  customerName: string;
  lines: BillLine[];
  /** Money in rupees to 2 decimals. */
  subtotal: number;
  gst: number;
  total: number;
  mode: BillMode;
  createdAt: string;
  /** Khata row written when the bill was converted to udhaar. */
  transactionId?: string | null;
};

export type BillingState = {
  items: Item[];
  bills: Bill[];
};
