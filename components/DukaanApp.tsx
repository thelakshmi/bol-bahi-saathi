"use client";

import {
  Activity,
  ArrowUpRight,
  AudioLines,
  IndianRupee,
  Loader2,
  RefreshCw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ActionBar from "@/components/ActionBar";
import ConfirmSheet from "@/components/ConfirmSheet";
import KhataCard from "@/components/KhataCard";
import StoreHeader from "@/components/StoreHeader";
import SummaryCard from "@/components/SummaryCard";
import TranscriptCard from "@/components/TranscriptCard";
import { useMarketNoise } from "@/hooks/useMarketNoise";
import { useVoicePipeline, type PendingClarification } from "@/hooks/useVoicePipeline";
import { dateTimeLabel, formatRupees } from "@/lib/format";
import { balanceForCustomer, summaryFor, todayTransactions } from "@/lib/ledger";
import { createSeedLedger } from "@/lib/seed";
import type {
  Capabilities,
  Ledger,
  StorageProvider,
  Transaction,
  VoiceResponse,
} from "@/lib/types";

const LEDGER_KEY = "dukaan-saathi-ledger-v1";

/** Demo phrases that exercise every branch of the parser, in order. */
const SAMPLES = [
  "Ramesh ko 340 udhaar likh do",
  "Shivaji Nagar waale Ramesh ke teen sau chaalis likh do",
  "Kavita ne 200 jama kiye",
  "nahi, 430",
  "Aaj kitna udhaar gaya?",
  "Meena ka baki kitna hai?",
];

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
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [storage, setStorage] = useState<StorageProvider>("local");
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [ready, setReady] = useState(false);
  const [turn, setTurn] = useState<(VoiceResponse & { latency: number }) | null>(null);
  const [pendingWrite, setPendingWrite] = useState<PendingWrite | null>(null);
  const [undoLeft, setUndoLeft] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [voiceLock, setVoiceLock] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [status, setStatus] = useState<"idle" | "recording" | "processing">("idle");

  const ledgerRef = useRef<Ledger | null>(null);
  const pendingRef = useRef<PendingClarification | null>(null);
  const noise = useMarketNoise();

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
        };
        if (cancelled) return;

        setCaps(capsData);
        setStorage(ledgerData.storage);
        setLedger(
          ledgerData.storage === "local"
            ? (readLocalLedger() ?? ledgerData.ledger)
            : ledgerData.ledger,
        );
      } catch {
        if (!cancelled) {
          setLedger(createSeedLedger());
          setNotice("Server se ledger nahi mila — demo seed ke saath chal raha hai.");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Browser-local persistence, explicitly demo-scoped (no keys → no database).
  useEffect(() => {
    if (!ledger || storage !== "local") return;
    try {
      window.localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
    } catch {
      // Private mode: the in-memory ledger still works.
    }
  }, [ledger, storage]);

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
      setNotice("Entry wapas le li gayi.");
      pipeline.speak("Theek hai, entry wapas le li gayi.");
    } catch {
      setNotice("Undo nahi ho paya — dobara try karein.");
    }
  }, [pendingWrite, pipeline, refresh, storage]);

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

  const caption = useMemo(() => {
    if (status === "processing") return "Saathi soch raha hai…";
    if (status === "recording") return "Sun raha hoon · tap to finish";
    if (!voiceLock) return "Voice lock off · mic muted";
    if (!pipeline.speechSupported && !caps?.stt.length)
      return "Mic unavailable · try a sample phrase";
    return "Tap to Speak / बोलिए";
  }, [caps?.stt.length, pipeline.speechSupported, status, voiceLock]);

  const paddingBottom = 176 + (turn ? 150 : 0) + (pendingWrite ? 104 : 0);

  /* ---------------------------------------------------------------------- */

  if (!ready || !ledger || !summary) {
    return (
      <div className="app-frame">
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-3xl bg-brand text-[#F6F3EC]">
            <AudioLines size={26} />
          </div>
          <p className="text-[15px] font-bold text-ink">Khata khul raha hai…</p>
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

          {notice && (
            <div className="flex items-start gap-2 rounded-2xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-[12.5px] leading-snug text-[#92400E]">
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              <span className="flex-1">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-[11px] font-bold uppercase tracking-wide"
              >
                Dismiss
              </button>
            </div>
          )}

          {status === "processing" && (
            <div className="flex items-center gap-2 rounded-2xl bg-brand-soft px-3.5 py-2.5 text-[12.5px] font-semibold text-brand">
              <Loader2 size={14} className="animate-spin" />
              STT → intent parser → khata update chal raha hai…
            </div>
          )}

          {/* Sample phrases: the fastest way to demo every parser branch. */}
          <section>
            <p className="mb-2 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
              <Sparkles size={12} className="text-accent" />
              Try a phrase
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="chip"
                  onClick={() => void pipeline.sendText(sample)}
                  disabled={status === "processing"}
                >
                  {sample}
                </button>
              ))}
            </div>
          </section>

          {/* Khata list */}
          <section>
            <header className="mb-2 flex items-end justify-between">
              <div>
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                  <ArrowUpRight size={12} className="text-accent" />
                  Customer khata
                </p>
                <h2 className="text-[17px] font-extrabold leading-tight text-ink">
                  {summary.withBalance} of {summary.customerCount} have baki
                </h2>
              </div>
              <span className="badge-pill bg-surface-alt text-ink-soft">
                {formatRupees(summary.outstanding)} total
              </span>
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
            <p className="mb-2 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
              <Activity size={12} className="text-brand" />
              Aaj ki halchal
            </p>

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
                        {customer?.name ?? "Customer"}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {transaction.note} · {dateTimeLabel(transaction.createdAt)}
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
                  <IndianRupee size={14} /> Aaj abhi koi entry nahi.
                </li>
              )}
            </ul>
          </section>

          {/* Pipeline status — which providers are live right now. */}
          <footer className="flex flex-wrap items-center gap-1.5 pb-4">
            <span
              className={`badge-pill ${
                storage === "supabase" ? "badge-brand" : "bg-surface-alt text-ink-soft"
              }`}
            >
              {storage === "supabase" ? "Supabase · live ledger" : "Demo mode · local storage"}
            </span>
            <span className="badge-pill bg-surface-alt text-ink-soft">
              STT · {caps?.stt.length ? caps.model.stt : "browser"}
            </span>
            <span className="badge-pill bg-surface-alt text-ink-soft">
              Brain · {caps?.model.intent}
            </span>
            <span className="badge-pill bg-surface-alt text-ink-soft">
              Voice · {caps?.model.tts}
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand"
            >
              <RefreshCw size={12} /> Refresh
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
                  ?.name ?? "Customer"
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
            listening={status === "recording"}
            processing={status === "processing"}
            voiceLock={voiceLock}
            soundOn={soundOn}
            noiseActive={noise.active}
            canvasRef={pipeline.canvasRef}
            onMicToggle={() => {
              if (status === "recording") pipeline.stop();
              else void pipeline.start();
            }}
            onToggleNoise={noise.toggle}
            onToggleSound={() => setSoundOn((value) => !value)}
            caption={caption}
          />
        </div>
      </div>
    </div>
  );
}
