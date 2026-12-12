"use client";

import { AudioLines, IndianRupee, Loader2, Plus, RefreshCw, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ActionBar from "@/components/ActionBar";
import AddSheet from "@/components/AddSheet";
import BillSheet from "@/components/BillSheet";
import ConfirmSheet from "@/components/ConfirmSheet";
import ItemsSheet from "@/components/ItemsSheet";
import KhataCard from "@/components/KhataCard";
import QuickActions from "@/components/QuickActions";
import StoreHeader from "@/components/StoreHeader";
import SummaryCard from "@/components/SummaryCard";
import TranscriptCard from "@/components/TranscriptCard";
import { useLang } from "@/components/LanguageProvider";
import { useBilling, type BillDraft } from "@/hooks/useBilling";
import { useVoicePipeline, type PendingClarification } from "@/hooks/useVoicePipeline";
import { decrementStock, nextBillNumber, stockDeltas } from "@/lib/billing";
import { dateTimeLabel, formatRupees } from "@/lib/format";
import { SAMPLE_PHRASES, type StringKey } from "@/lib/i18n";
import { balanceForCustomer, summaryFor, todayTransactions } from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import type {
  Bill,
  Capabilities,
  Customer,
  Ledger,
  StorageProvider,
  Transaction,
  VoiceResponse,
} from "@/lib/types";

const LEDGER_KEY = "dukaan-saathi-ledger-v1";

type PendingWrite = { transaction: Transaction; balance: number | null };

function readLocalLedger(): Ledger | null {
  try {
    const saved = window.localStorage.getItem(LEDGER_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Ledger;
    if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.transactions)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function DukaanApp() {
  const { lang, t } = useLang();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [storage, setStorage] = useState<StorageProvider>("local");
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [ready, setReady] = useState(false);
  const [turn, setTurn] = useState<(VoiceResponse & { latency: number }) | null>(null);
  const [pendingWrite, setPendingWrite] = useState<PendingWrite | null>(null);
  const [undoLeft, setUndoLeft] = useState(0);
  /** Boot notices are keyed so they re-translate when the language changes. */
  const [noticeKey, setNoticeKey] = useState<StringKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [voiceLock, setVoiceLock] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [status, setStatus] = useState<"idle" | "recording" | "processing">("idle");
  const [draft, setDraft] = useState("");
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [billSheetOpen, setBillSheetOpen] = useState(false);
  const [itemsSheetOpen, setItemsSheetOpen] = useState(false);

  const ledgerRef = useRef<Ledger | null>(null);
  const pendingRef = useRef<PendingClarification | null>(null);
  const billing = useBilling();

  useEffect(() => {
    ledgerRef.current = ledger;
  }, [ledger]);

  /* ---------------------------------------------------------------------- */
  /* Boot: capabilities + ledger                                             */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const [capsResponse, ledgerResponse] = await Promise.all([
          fetch("/api/capabilities"),
          fetch("/api/ledger"),
        ]);
        const capsData = (await capsResponse.json()) as Capabilities;
        const ledgerData = (await ledgerResponse.json()) as {
          storage: StorageProvider;
          ledger: Ledger;
          fallback?: boolean;
          configured?: boolean;
          error?: string;
        };
        if (cancelled) return;

        setCaps(capsData);
        setStorage(ledgerData.storage);
        setLedger(
          ledgerData.storage === "local"
            ? (readLocalLedger() ?? ledgerData.ledger)
            : ledgerData.ledger,
        );

        // Keys are present but the schema has not been created yet — or the
        // database cannot be reached at all. Say which, so the fix is obvious.
        if (ledgerData.fallback && ledgerData.configured) {
          const reason = ledgerData.error ?? "";
          const offline =
            /fetch|network|dns|resolve|timeout|timed out|enotfound|etimedout|eai_again|unavailable/i.test(
              reason,
            );
          setNoticeKey(offline ? "app.noticeOffline" : "app.noticeSchema");
        }
      } catch {
        if (!cancelled) {
          setLedger(createSeedLedger());
          setNoticeKey("app.noticeSeed");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Browser-local persistence, explicitly demo-scoped. The copy is kept fresh
  // even while Supabase is the source of truth, so it doubles as the shadow
  // that takes over — without losing entries — when the database is unreachable.
  useEffect(() => {
    if (!ledger) return;
    try {
      window.localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
    } catch {
      // Private mode: the in-memory ledger still works.
    }
  }, [ledger]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/ledger", { cache: "no-store" });
      const data = (await response.json()) as { storage: StorageProvider; ledger: Ledger };
      if (data.storage === "supabase") setLedger(data.ledger);
    } catch {
      // Ignore: the current in-memory view stays valid.
    }
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Voice pipeline                                                          */
  /* ---------------------------------------------------------------------- */

  const handleResult = useCallback(
    (result: VoiceResponse & { latency: number }) => {
      setTurn(result);
      if (result.ledger) setLedger(result.ledger);
      else if (storage === "supabase") void refresh();

      const intent = result.intent;
      if (result.ok && intent.status === "OK" && result.transaction) {
        setPendingWrite({ transaction: result.transaction, balance: result.balance ?? null });
        pendingRef.current = null;
      } else if (intent.status === "NEEDS_CLARIFICATION" && (intent.amount || intent.customerId)) {
        // Hold whichever half the shopkeeper hasn't answered yet — the amount
        // or the customer — so the next utterance can complete the entry.
        pendingRef.current = {
          amount: intent.amount ?? 0,
          action: intent.action === "RECEIVE_PAYMENT" ? "RECEIVE_PAYMENT" : "ADD_UDHAAR",
          correctedFrom: intent.correctedFrom ?? null,
          customerId: intent.customerId ?? null,
          candidates: intent.candidates,
        };
      } else if (intent.status === "OK") {
        pendingRef.current = null;
      }
    },
    [refresh, storage],
  );

  const pipeline = useVoicePipeline({
    capabilities: caps,
    ledgerRef,
    pendingRef,
    soundOn,
    voiceLocked: !voiceLock,
    lang,
    onResult: handleResult,
    onStatus: setStatus,
    onNotice: setNotice,
  });

  /* ---------------------------------------------------------------------- */
  /* Undo window (10 seconds)                                                */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (!pendingWrite) return;
    setUndoLeft(10);
    const started = Date.now();
    const timer = window.setInterval(() => {
      const left = Math.max(0, 10 - Math.floor((Date.now() - started) / 1000));
      setUndoLeft(left);
      if (left === 0) window.clearInterval(timer);
    }, 300);
    return () => window.clearInterval(timer);
  }, [pendingWrite]);

  const undo = useCallback(async () => {
    const write = pendingWrite;
    if (!write) return;
    try {
      const response = await fetch("/api/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: write.transaction.id,
          ledger: storage === "local" ? ledgerRef.current : undefined,
        }),
      });
      const data = (await response.json()) as { ok: boolean; ledger?: Ledger };
      if (!data.ok) throw new Error("undo failed");
      if (data.ledger) setLedger(data.ledger);
      else await refresh();

      setPendingWrite(null);
      setTurn(null);
      pendingRef.current = null;
      setNotice(t("app.undoOk"));
      pipeline.speak(t("app.undoSpoken"));
    } catch {
      setNotice(t("app.undoFail"));
    }
  }, [pendingWrite, pipeline, refresh, storage, t]);

  /* ---------------------------------------------------------------------- */
  /* Manual writes: add customer + typed entry (same ledger, no voice)       */
  /* ---------------------------------------------------------------------- */

  const addCustomer = useCallback(
    async (input: { name: string; locality: string; phone: string }) => {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          ledger: storage === "local" ? ledgerRef.current : undefined,
        }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        customer?: Customer;
        ledger?: Ledger;
        error?: string;
      };
      if (!data.ok || !data.ledger || !data.customer)
        throw new Error(data.error ?? t("add.errSave"));
      setLedger(data.ledger);
      setNotice(t("app.customerOpened", { name: data.customer.name }));
    },
    [storage, t],
  );

  const addEntry = useCallback(
    async (input: {
      customerId: string;
      amount: number;
      type: "credit" | "payment";
      note: string;
    }) => {
      const response = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          ledger: storage === "local" ? ledgerRef.current : undefined,
        }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        ledger?: Ledger;
        transaction?: Transaction;
        balance?: number;
        error?: string;
      };
      if (!data.ok || !data.ledger || !data.transaction)
        throw new Error(data.error ?? t("add.errEntry"));
      setLedger(data.ledger);
      setNotice(null);
      setPendingWrite({ transaction: data.transaction, balance: data.balance ?? null });
    },
    [storage, t],
  );

  /* ---------------------------------------------------------------------- */
  /* Billing: bills write through the API, then land in state + shadow       */
  /* ---------------------------------------------------------------------- */

  const createBill = useCallback(
    async (billDraft: BillDraft): Promise<Bill> => {
      const response = await fetch("/api/billing/bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bill: { number: nextBillNumber(billing.bills), ...billDraft },
          // Deltas, not absolutes: the server subtracts from whatever stock
          // the shelf holds right now, so a stale tab cannot clobber it.
          stock: stockDeltas(billDraft.lines),
          ledger: storage === "local" ? ledgerRef.current : undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok: boolean;
        bill?: Bill;
        ledger?: Ledger;
        error?: string;
      };
      if (!data.ok || !data.bill) {
        throw new Error(t((data.error ?? "bill.errSave") as StringKey));
      }
      billing.commitBill(data.bill, decrementStock(billing.items, billDraft.lines));
      // Udhaar bills change a khata balance; cash and UPI ones never touch it.
      if (data.ledger) setLedger(data.ledger);
      return data.bill;
    },
    [billing, storage, t],
  );

  const sendDraft = useCallback(() => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    void pipeline.sendText(text);
  }, [draft, pipeline]);

  /* ---------------------------------------------------------------------- */
  /* Derived                                                                 */
  /* ---------------------------------------------------------------------- */

  const summary = useMemo(() => (ledger ? summaryFor(ledger) : null), [ledger]);
  const today = useMemo(() => (ledger ? todayTransactions(ledger.transactions) : []), [ledger]);
  const ranked = useMemo(() => {
    if (!ledger) return [];
    return [...ledger.customers]
      .map((customer) => ({
        customer,
        balance: balanceForCustomer(ledger.transactions, customer.id),
      }))
      .sort((a, b) => b.balance - a.balance);
  }, [ledger]);

  // Live recording timer — proof the mic is capturing right now, and a stuck
  // "Sun raha hoon…" would be visible instead of silent.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (status !== "recording") {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(
      () => setElapsed(Math.round((Date.now() - started) / 1000)),
      400,
    );
    return () => window.clearInterval(timer);
  }, [status]);

  const caption = useMemo(() => {
    if (status === "processing") return t("app.processing");
    if (status === "recording") {
      return elapsed > 0 ? t("app.listeningN", { n: elapsed }) : t("app.listening");
    }
    if (!voiceLock) return t("app.locked");
    if (!pipeline.speechSupported && !caps?.stt.length) return t("app.noMic");
    return t("app.tapSpeak");
  }, [caps?.stt.length, elapsed, pipeline.speechSupported, status, t, voiceLock]);

  const paddingBottom = 224 + (turn ? 150 : 0) + (pendingWrite ? 104 : 0);

  /* ---------------------------------------------------------------------- */

  if (!ready || !ledger || !summary) {
    return (
      <div className="app-frame">
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-3xl bg-brand text-[#F6F3EC]">
            <AudioLines size={26} />
          </div>
          <p className="text-[15px] font-bold text-ink">{t("app.loading")}</p>
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-line">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-accent" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-frame">
      <div className="page-scroll" style={{ paddingBottom }}>
        <StoreHeader
          voiceLock={voiceLock}
          onToggleVoiceLock={() => setVoiceLock((value) => !value)}
        />

        <main className="space-y-4 px-4 pt-4">
          <SummaryCard
            outstanding={summary.outstanding}
            todayCredit={summary.todayCredit}
            todayPayment={summary.todayPayment}
          />

          {/* Billing doors: the bill builder and the shelf, one tap each. */}
          <QuickActions
            onNewBill={() => setBillSheetOpen(true)}
            onItems={() => setItemsSheetOpen(true)}
          />

          {/* Mic failures used to vanish — the hook's error state was never rendered. */}
          {pipeline.error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[12.5px] leading-snug text-danger"
            >
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              <span className="flex-1">{pipeline.error}</span>
              <button
                type="button"
                onClick={pipeline.clearError}
                className="text-[11px] font-bold uppercase tracking-wide"
              >
                {t("common.dismiss")}
              </button>
            </div>
          )}

          {(notice || noticeKey) && (
            <div className="flex items-start gap-2 rounded-2xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-[12.5px] leading-snug text-[#92400E]">
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              <span className="flex-1">{noticeKey ? t(noticeKey) : notice}</span>
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setNoticeKey(null);
                }}
                className="text-[11px] font-bold uppercase tracking-wide"
              >
                {t("common.dismiss")}
              </button>
            </div>
          )}

          {status === "processing" && (
            <div className="flex items-center gap-2 rounded-2xl bg-brand-soft px-3.5 py-2.5 text-[12.5px] font-semibold text-brand">
              <Loader2 size={14} className="animate-spin" />
              {t("app.processing")}
            </div>
          )}

          {/* Four short phrases, one scrollable row — every parser branch. */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SAMPLE_PHRASES[lang].map((sample) => (
              <button
                key={sample}
                type="button"
                className="chip shrink-0"
                onClick={() => void pipeline.sendText(sample)}
                disabled={status === "processing"}
              >
                {sample}
              </button>
            ))}
          </div>

          {/* Khata list */}
          <section>
            <header className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[17px] font-extrabold leading-tight text-ink">
                  {t("app.khata")}
                </h2>
                <p className="text-[12px] leading-tight text-muted">
                  {t("app.khataSub", {
                    amount: formatRupees(summary.outstanding),
                    with: summary.withBalance,
                    total: summary.customerCount,
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddSheetOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-3.5 py-2 text-[12.5px] font-bold text-[#F6F3EC] shadow-[0_8px_18px_-12px_rgb(18_48_36_/_0.9)] transition active:scale-95"
              >
                <Plus size={14} strokeWidth={2.6} />
                {t("app.add")}
              </button>
            </header>

            <div className="space-y-2.5">
              {ranked.map(({ customer, balance }) => (
                <KhataCard
                  key={customer.id}
                  customer={customer}
                  balance={balance}
                  transactions={ledger.transactions}
                />
              ))}
            </div>
          </section>

          {/* Today's activity */}
          <section className="rounded-[18px] border border-line bg-surface p-3.5">
            <h2 className="mb-2.5 text-[13.5px] font-bold text-ink">{t("app.today")}</h2>

            <ul className="space-y-2.5">
              {today.slice(0, 8).map((transaction) => {
                const customer = ledger.customers.find(
                  (item) => item.id === transaction.customerId,
                );
                const isCredit = transaction.type === "credit";
                return (
                  <li key={transaction.id} className="flex items-center gap-3">
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[12px] font-bold ${
                        isCredit ? "bg-accent-soft text-[#92400E]" : "bg-brand-soft text-brand"
                      }`}
                    >
                      {customer?.initials ?? "?"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-ink">
                        {customer?.name ?? t("common.customer")}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {transaction.note} · {dateTimeLabel(transaction.createdAt, lang)}
                      </span>
                    </span>
                    <span
                      className={`balance-amount text-[14.5px] font-bold ${
                        isCredit ? "text-accent" : "text-success"
                      }`}
                    >
                      {isCredit ? "+" : "−"}
                      {formatRupees(transaction.amount)}
                    </span>
                  </li>
                );
              })}
              {!today.length && (
                <li className="flex items-center gap-2 text-[13px] text-muted">
                  <IndianRupee size={14} /> {t("app.todayEmpty")}
                </li>
              )}
            </ul>
          </section>

          {/* One quiet status line — the details live in the transcript card. */}
          <footer className="flex items-center gap-2 pb-4">
            <span className="text-[11.5px] text-muted">
              {storage === "supabase" ? t("app.footerLive") : t("app.footerLocal")}
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand"
            >
              <RefreshCw size={12} /> {t("common.refresh")}
            </button>
          </footer>
        </main>
      </div>

      {/* Fixed stack above the mic: confirmation → transcript → action bar. */}
      <div className="action-bar">
        <div className="space-y-2.5">
          {pendingWrite && (
            <ConfirmSheet
              transaction={pendingWrite.transaction}
              customerName={
                ledger.customers.find((item) => item.id === pendingWrite.transaction.customerId)
                  ?.name ?? t("common.customer")
              }
              balance={pendingWrite.balance}
              secondsLeft={undoLeft}
              onUndo={() => void undo()}
            />
          )}

          {turn && (
            <TranscriptCard
              turn={turn}
              onReplay={() => pipeline.speak(turn.reply, turn.audio)}
              onDismiss={() => setTurn(null)}
            />
          )}

          <ActionBar
            listening={pipeline.listening}
            processing={status === "processing"}
            voiceLock={voiceLock}
            soundOn={soundOn}
            draft={draft}
            canvasRef={pipeline.canvasRef}
            onDraftChange={setDraft}
            onSendDraft={sendDraft}
            onMicToggle={() => {
              // Drive the button from the pipeline's real listening state, not
              // from `status` — a failed turn used to leave status stuck on
              // "recording" and every later tap became a silent no-op.
              if (pipeline.listening) pipeline.stop();
              else void pipeline.start();
            }}
            onToggleSound={() => setSoundOn((value) => !value)}
            caption={caption}
          />
        </div>
      </div>

      <AddSheet
        open={addSheetOpen}
        customers={ledger.customers}
        onClose={() => setAddSheetOpen(false)}
        onAddCustomer={addCustomer}
        onAddEntry={addEntry}
      />

      <ItemsSheet
        open={itemsSheetOpen}
        items={billing.items}
        onClose={() => setItemsSheetOpen(false)}
        onSave={billing.saveItem}
      />

      <BillSheet
        open={billSheetOpen}
        items={billing.items}
        bills={billing.bills}
        customers={ledger.customers}
        onClose={() => setBillSheetOpen(false)}
        onCreateBill={createBill}
      />
    </div>
  );
}
