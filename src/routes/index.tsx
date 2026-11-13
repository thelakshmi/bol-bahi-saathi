import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  IndianRupee,
  LayoutDashboard,
  Mic,
  MicOff,
  MoreHorizontal,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UsersRound,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import {
  answerQuestion,
  balanceForCustomer,
  clearSavedData,
  createSeedData,
  customersWithBalance,
  dailySeries,
  DEMO_PHRASES,
  formatRupees,
  outstandingTotal,
  parseCommand,
  readSavedData,
  saveDemoData,
  sortTransactions,
  totalsForDay,
  type Customer,
  type DailyPoint,
  type DemoData,
  type Transaction,
} from "@/lib/dukaan-demo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dukaan Saathi — Your shop, in your words" },
      {
        name: "description",
        content:
          "A voice-first daily khata for India's neighbourhood kirana shops. Track udhaar, payments and customer balances by simply speaking.",
      },
      { property: "og:title", content: "Dukaan Saathi — Your shop, in your words" },
      {
        property: "og:description",
        content:
          "Aap boliye, Saathi likhega. Voice-led udhaar and payments for neighbourhood kirana shops.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/og.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "/og.png" },
    ],
    links: [{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }],
  }),
  component: App,
});

type Screen = "home" | "voice" | "khata" | "insights";
type Draft = { customerId: string; amount: number; type: "credit" | "payment"; phrase: string };
type PendingEntry = { amount: number; type: "credit" | "payment" };

const money = (amount: number) => formatRupees(amount);

function App() {
  const [data, setData] = useState<DemoData>(() => createSeedData());
  const [hydrated, setHydrated] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftCandidates, setDraftCandidates] = useState<string[]>([]);
  const [pendingEntry, setPendingEntry] = useState<PendingEntry | null>(null);
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState("");
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [query, setQuery] = useState("");
  const [queryAnswer, setQueryAnswer] = useState("");
  const recognition = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const saved = readSavedData();
    if (saved) setData(saved);
    setHydrated(true);
    const SpeechRecognitionConstructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    setSpeechSupported(Boolean(SpeechRecognitionConstructor));
    const synth = window.speechSynthesis;
    if (synth) {
      setTtsSupported(true);
      setVoiceEnabled(true);
      const loadVoices = () => setVoices(synth.getVoices());
      loadVoices();
      synth.addEventListener("voiceschanged", loadVoices);
      return () => {
        synth.removeEventListener("voiceschanged", loadVoices);
        recognition.current?.abort();
      };
    }
    return () => recognition.current?.abort();
  }, []);

  useEffect(() => {
    if (hydrated) saveDemoData(data);
  }, [data, hydrated]);

  /** Speak Saathi's reply out loud when the browser can. Never blocks the demo. */
  const say = useCallback(
    (text: string) => {
      if (!voiceEnabled || !text || typeof window === "undefined") return;
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const hindi = voices.find((voice) => voice.lang?.toLowerCase().startsWith("hi"));
        const english = voices.find((voice) => voice.lang?.toLowerCase().startsWith("en"));
        if (hindi) utterance.voice = hindi;
        else if (english) utterance.voice = english;
        utterance.lang = utterance.voice?.lang ?? "hi-IN";
        utterance.rate = 0.98;
        utterance.pitch = 1;
        synth.speak(utterance);
      } catch {
        // Speech output is a nicety; the ledger never depends on it.
      }
    },
    [voiceEnabled, voices],
  );

  const dayTotals = useMemo(() => totalsForDay(data.transactions), [data.transactions]);
  const outstanding = useMemo(() => outstandingTotal(data.transactions), [data.transactions]);
  const todayTransactions = useMemo(
    () =>
      sortTransactions(
        data.transactions.filter((transaction) => transaction.dayOffset === 0),
      ).reverse(),
    [data.transactions],
  );
  const filteredCustomers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.customers.filter(
      (customer) => !needle || `${customer.name} ${customer.area}`.toLowerCase().includes(needle),
    );
  }, [data.customers, search]);
  const currentCustomer =
    data.customers.find((customer) => customer.id === selectedCustomer) ?? null;
  const currentCustomerTransactions = useMemo(
    () =>
      currentCustomer
        ? sortTransactions(
            data.transactions.filter(
              (transaction) => transaction.customerId === currentCustomer.id,
            ),
          ).reverse()
        : [],
    [currentCustomer, data.transactions],
  );

  const processPhrase = (phrase: string) => {
    setTranscript(phrase);
    const result = parseCommand(phrase, data.customers, Boolean(draft));

    if (result.kind === "draft") {
      if (result.customerIds.length > 1) {
        setDraftCandidates(result.customerIds);
        setPendingEntry({ amount: result.amount, type: result.type });
        const names = result.customerIds
          .map((id) => data.customers.find((customer) => customer.id === id)?.name)
          .filter(Boolean)
          .join(" ya ");
        setReply(`${names} — dono naam hain. Aap kaun se hain?`);
        return;
      }
      const customerId = result.customerIds[0];
      if (!customerId) return;
      setDraft({ customerId, amount: result.amount, type: result.type, phrase });
      setDraftCandidates([]);
      setPendingEntry(null);
      const customerName = data.customers.find((customer) => customer.id === customerId)?.name;
      const text = `${customerName} ke naam par ${money(result.amount)} ${result.type === "credit" ? "udhaar" : "jama"}. Save karne se pehle check kar lein.`;
      setReply(text);
      say(text);
      return;
    }

    if (result.kind === "correction") {
      if (draft) {
        setDraft({ ...draft, amount: result.amount, phrase });
        const text = `Theek hai, amount ${money(result.amount)} kar diya. Save karne se pehle check kar lein.`;
        setReply(text);
        say(text);
      } else {
        const text =
          "Mujhe koi entry nahi mili jise theek kar sakta hoon. Pehle customer ka naam aur amount bataiye.";
        setReply(text);
        say(text);
      }
      return;
    }

    if (result.kind === "query") {
      const answer = answerQuestion(phrase, data);
      setQueryAnswer(answer);
      setReply(answer);
      say(answer);
      return;
    }

    const text =
      "Customer aur amount samajh nahi aaya. Neeche diye gaye sample phrase try karein, ya customer ka naam aur amount type karein.";
    setReply(text);
    say(text);
  };

  const startListening = () => {
    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRecognitionConstructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognitionConstructor) {
      setReply(
        "Live speech is this browser mein available nahi hai. Sample phrase tap karke conversation try karein.",
      );
      return;
    }
    const session = new SpeechRecognitionConstructor();
    recognition.current = session;
    session.lang = "hi-IN";
    session.interimResults = true;
    session.continuous = false;
    session.onresult = (event) => {
      const speech = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      setTranscript(speech);
      if (event.results[event.results.length - 1]?.isFinal && speech) processPhrase(speech);
    };
    session.onerror = () => {
      setListening(false);
      setReply("Aawaz saaf nahi aayi. Dobara try karein ya sample phrase tap karein.");
    };
    session.onend = () => setListening(false);
    try {
      session.start();
      setListening(true);
      setReply("Sun raha hoon...");
    } catch {
      setListening(false);
      setReply("Microphone start nahi hua. Sample phrase use karein.");
    }
  };

  const selectDraftCustomer = (customerId: string) => {
    if (!draftCandidates.length) return;
    const entry = pendingEntry ?? { amount: 0, type: "credit" as const };
    setDraft({ customerId, amount: entry.amount, type: entry.type, phrase: transcript });
    setDraftCandidates([]);
    setPendingEntry(null);
    const name = data.customers.find((customer) => customer.id === customerId)?.name;
    const text = `${name} select ho gaya. Amount ${money(entry.amount)} — save karne se pehle check kar lein.`;
    setReply(text);
    say(text);
  };

  const confirmDraft = () => {
    if (!draft || draft.amount <= 0) return;
    const now = new Date();
    const transaction: Transaction = {
      id: `demo-${Date.now()}`,
      customerId: draft.customerId,
      amount: draft.amount,
      type: draft.type,
      note: draft.type === "credit" ? "Voice khata entry" : "Payment received",
      createdAt: now.toISOString(),
      dayOffset: 0,
      timeLabel: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    };
    setData((current) => ({ ...current, transactions: [transaction, ...current.transactions] }));
    const customer = data.customers.find((item) => item.id === draft.customerId);
    const nextBalance =
      balanceForCustomer(data.transactions, draft.customerId) +
      (draft.type === "credit" ? draft.amount : -draft.amount);
    const text = `${customer?.name ?? "Customer"} ke khata mein ${money(draft.amount)} ${draft.type === "credit" ? "udhaar" : "jama"} save ho gaya. Ab balance ${money(nextBalance)} hai.`;
    setReply(text);
    say(text);
    setDraft(null);
    setDraftCandidates([]);
    setPendingEntry(null);
    toast.success("Entry saved", {
      description: `${customer?.name ?? "Customer"} · ${money(draft.amount)} ${draft.type === "credit" ? "udhaar diya" : "collected"}`,
    });
  };

  const cancelDraft = () => {
    setDraft(null);
    setDraftCandidates([]);
    setPendingEntry(null);
    const text = "Entry cancel ho gaya. Khata mein kuch nahi joda gaya.";
    setReply(text);
    say(text);
  };

  const submitQuery = (value = query) => {
    const question = value.trim();
    if (!question) return;
    setQuery(question);
    const answer = answerQuestion(question, data);
    setQueryAnswer(answer);
    say(answer);
  };

  const openVoice = () => {
    setScreen("voice");
    setDraft(null);
    setDraftCandidates([]);
    setPendingEntry(null);
    setTranscript("");
    setReply("Namaste! Sale ya payment bataiye, main review ke liye tayyar kar deta hoon.");
  };

  const resetDemo = () => {
    clearSavedData();
    setData(createSeedData());
    setDraft(null);
    setDraftCandidates([]);
    setPendingEntry(null);
    setTranscript("");
    setQuery("");
    setQueryAnswer("");
    setSelectedCustomer(null);
    setSearch("");
    setReply("Demo reset ho gaya — naya sample khata taiyaar hai.");
    toast.success("Demo reset", { description: "Original sample ledger wapas aa gaya." });
  };

  const navItems: { id: Screen; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "home", label: "Home", icon: LayoutDashboard },
    { id: "khata", label: "Khata", icon: UsersRound },
    { id: "insights", label: "Insights", icon: Activity },
  ];

  return (
    <div className="app-shell min-h-screen bg-background text-foreground">
      <aside className="desktop-sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <span>D</span>
            <i />
          </div>
          <div>
            <p className="brand-name">
              dukaan<span>saathi</span>
            </p>
            <p className="brand-sub">YOUR SHOP. YOUR WORDS.</p>
          </div>
        </div>
        <p className="sidebar-label">YOUR SHOP</p>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant="ghost"
              className={`nav-item ${screen === id ? "nav-active" : ""}`}
              onClick={() => {
                setScreen(id);
                setSelectedCustomer(null);
              }}
            >
              <Icon size={18} strokeWidth={1.8} />
              {label}
              {id === "khata" && <span className="nav-count">{data.customers.length}</span>}
            </Button>
          ))}
          <Button
            variant="ghost"
            className={`nav-item ${screen === "voice" ? "nav-active" : ""}`}
            onClick={openVoice}
          >
            <AudioLines size={18} strokeWidth={1.8} />
            Talk to Saathi
          </Button>
        </nav>
        <div className="sidebar-bottom">
          <button type="button" className="reset-button" onClick={resetDemo}>
            <RefreshCw size={14} strokeWidth={1.9} />
            Reset demo data
          </button>
          <div className="shop-profile">
            <div className="shop-avatar">RK</div>
            <div>
              <strong>Raju Kirana Store</strong>
              <span>Shivaji Nagar, Pune</span>
            </div>
            <MoreHorizontal size={18} />
          </div>
          <div className="privacy-note">
            <span className="privacy-dot" /> Demo mode <span className="demo-pill">LOCAL</span>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="mobile-brand">
            <div className="brand-mark small">
              <span>D</span>
              <i />
            </div>
            <span>
              dukaan<span className="brand-inline">saathi</span>
            </span>
          </div>
          <div className="breadcrumb">
            <span>Raju Kirana Store</span>
            <ChevronRight size={14} />
            <strong>
              {screen === "home"
                ? "Overview"
                : screen === "khata"
                  ? "Customer khata"
                  : screen === "insights"
                    ? "Business insights"
                    : "Talk to Saathi"}
            </strong>
          </div>
          <div className="topbar-right">
            <span className="today-label">
              <span className="status-dot" /> Store open
            </span>
            <span className="topbar-divider" />
            <span className="top-date">{hydrated ? todayLabel() : ""}</span>
            <div className="top-avatar">RK</div>
          </div>
        </header>

        {screen === "home" && (
          <Dashboard
            data={data}
            transactions={todayTransactions}
            dayTotals={dayTotals}
            outstanding={outstanding}
            hydrated={hydrated}
            onTalk={openVoice}
            onKhata={() => setScreen("khata")}
            onInsights={() => setScreen("insights")}
            onOpenCustomer={(id) => {
              setSelectedCustomer(id);
              setScreen("khata");
            }}
          />
        )}
        {screen === "voice" && (
          <VoiceScreen
            listening={listening}
            speechSupported={speechSupported}
            ttsSupported={ttsSupported}
            voiceEnabled={voiceEnabled}
            onVoiceToggle={() => {
              setVoiceEnabled((current) => {
                if (current) window.speechSynthesis?.cancel();
                return !current;
              });
            }}
            transcript={transcript}
            reply={reply}
            draft={draft}
            customers={data.customers}
            candidates={draftCandidates}
            onListen={startListening}
            onPhrase={processPhrase}
            onSelectCustomer={selectDraftCustomer}
            onConfirm={confirmDraft}
            onCancel={cancelDraft}
            onDraftChange={(change) =>
              setDraft((current) => (current ? { ...current, ...change } : current))
            }
          />
        )}
        {screen === "khata" && (
          <KhataScreen
            customers={filteredCustomers}
            allCustomers={data.customers}
            transactions={data.transactions}
            search={search}
            selectedCustomer={currentCustomer}
            customerTransactions={currentCustomerTransactions}
            onSearch={setSearch}
            onSelect={(id) => setSelectedCustomer(id)}
            onBack={() => setSelectedCustomer(null)}
            onTalk={openVoice}
          />
        )}
        {screen === "insights" && (
          <InsightsScreen
            data={data}
            dayTotals={dayTotals}
            outstanding={outstanding}
            query={query}
            answer={queryAnswer}
            onQueryChange={setQuery}
            onQuery={submitQuery}
          />
        )}
      </main>

      <nav className="mobile-nav" aria-label="Main navigation">
        {navItems.map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            variant="ghost"
            className={`mobile-nav-item ${screen === id ? "mobile-active" : ""}`}
            onClick={() => {
              setScreen(id);
              setSelectedCustomer(null);
            }}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Button>
        ))}
        <Button
          variant="ghost"
          className={`mobile-nav-item ${screen === "voice" ? "mobile-active" : ""}`}
          onClick={openVoice}
        >
          <AudioLines size={19} />
          <span>Saathi</span>
        </Button>
      </nav>

      <Toaster position="top-center" richColors={false} toastOptions={{ duration: 3200 }} />
    </div>
  );
}

function todayLabel() {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function Dashboard({
  data,
  transactions,
  dayTotals,
  outstanding,
  hydrated,
  onTalk,
  onKhata,
  onInsights,
  onOpenCustomer,
}: {
  data: DemoData;
  transactions: Transaction[];
  dayTotals: { credit: number; payment: number };
  outstanding: number;
  hydrated: boolean;
  onTalk: () => void;
  onKhata: () => void;
  onInsights: () => void;
  onOpenCustomer: (id: string) => void;
}) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Subah bakhair" : hour < 17 ? "Namaste" : "Shubh sandhya";
  const withBalance = customersWithBalance(data);
  return (
    <div className="page-content dashboard-page">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" />
            YOUR DAILY KHATA
          </p>
          <h1>
            {hydrated ? greeting : "Namaste"}, Raju ji <span className="wave-emoji">✳</span>
          </h1>
          <p className="welcome-copy">Aapki dukaan ka hisaab, ek nazar mein.</p>
        </div>
        <Button variant="outline" className="date-button">
          <Clock3 size={15} /> Today,{" "}
          {hydrated
            ? new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })
            : ""}
        </Button>
      </div>

      <section className="hero-band">
        <div className="hero-copy">
          <div className="hero-kicker">
            <span className="hero-icon">
              <Sparkles size={14} />
            </span>{" "}
            YOUR SHOP AT A GLANCE
          </div>
          <p className="hero-label">Total udhaar baaki</p>
          <p className="hero-amount">{money(outstanding)}</p>
          <p className="hero-detail">
            <span className="hero-trend">
              <ArrowUpRight size={13} /> {withBalance.length} customers
            </span>
            <span className="hero-detail-sep">·</span> across your khata
          </p>
        </div>
        <div className="hero-side">
          <div className="hero-ring">
            <div className="ring-inner">
              <Wallet size={21} />
              <span>KHATA</span>
            </div>
          </div>
          <div className="hero-caption">
            <span className="hero-dot" />{" "}
            {withBalance.length ? "Sabka hisaab ek jagah" : "All caught up"}
          </div>
        </div>
        <div className="hero-watermark">₹</div>
      </section>

      <div className="metrics-grid">
        <MetricCard
          label="Udhaar diya"
          amount={dayTotals.credit}
          icon={ArrowUpRight}
          detail="Today so far"
          tone="terracotta"
        />
        <MetricCard
          label="Paise aaye"
          amount={dayTotals.payment}
          icon={ArrowDownLeft}
          detail="Today so far"
          tone="sage"
        />
        <button className="metric-card people-card" onClick={onKhata}>
          <span className="metric-head">
            <span className="metric-icon neutral">
              <UsersRound size={17} />
            </span>
            <span className="metric-arrow">
              <ArrowRight size={15} />
            </span>
          </span>
          <span className="metric-label">Customers in khata</span>
          <span className="metric-value">{data.customers.length}</span>
          <span className="metric-detail">{withBalance.length} with balance</span>
        </button>
      </div>

      <section className="voice-banner">
        <div className="voice-banner-icon">
          <AudioLines size={22} />
        </div>
        <div className="voice-banner-copy">
          <p className="voice-banner-title">Aap boliye, Saathi likhega.</p>
          <p>Udhaar ho ya payment — bas bolkar batayein.</p>
        </div>
        <Button className="talk-button" onClick={onTalk}>
          <Mic size={17} />
          Talk to Saathi
          <ArrowRight size={16} />
        </Button>
        <div className="voice-banner-decoration">///</div>
      </section>

      <section className="transactions-section">
        <div className="section-header">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line" />
              THE LATEST
            </p>
            <h2>Aaj ki halchal</h2>
          </div>
          <Button variant="ghost" className="text-link" onClick={onInsights}>
            View insights
            <ArrowRight size={15} />
          </Button>
        </div>
        <div className="transaction-list">
          {transactions.length ? (
            transactions.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                customer={data.customers.find((customer) => customer.id === transaction.customerId)}
                onClick={() => onOpenCustomer(transaction.customerId)}
              />
            ))
          ) : (
            <div className="empty-transactions">
              Abhi koi entry nahi. Agli sale ek quick voice note se shuru ho sakti hai.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function MetricCard({
  label,
  amount,
  icon: Icon,
  detail,
  tone,
}: {
  label: string;
  amount: number;
  icon: typeof ArrowUpRight;
  detail: string;
  tone: "terracotta" | "sage";
}) {
  return (
    <div className="metric-card">
      <span className="metric-head">
        <span className={`metric-icon ${tone}`}>
          <Icon size={17} />
        </span>
        <span className="metric-period">TODAY</span>
      </span>
      <span className="metric-label">{label}</span>
      <span className="metric-value">{money(amount)}</span>
      <span className="metric-detail">{detail}</span>
    </div>
  );
}

function TransactionRow({
  transaction,
  customer,
  onClick,
}: {
  transaction: Transaction;
  customer: Customer | undefined;
  onClick: () => void;
}) {
  const isCredit = transaction.type === "credit";
  const when =
    transaction.dayOffset === 0 ? transaction.timeLabel : `${transaction.dayOffset}d ago`;
  return (
    <button className="transaction-row" onClick={onClick}>
      <span className={`customer-avatar avatar-${(customer?.id.length ?? 1) % 4}`}>
        {customer?.initials ?? "??"}
      </span>
      <span className="transaction-info">
        <strong>{customer?.name ?? "Customer"}</strong>
        <span>
          {transaction.note} <i>·</i> {when}
        </span>
      </span>
      <span className={`transaction-amount ${isCredit ? "credit-amount" : "payment-amount"}`}>
        {isCredit ? "+" : "−"}
        {money(transaction.amount)}
      </span>
      <ChevronRight className="row-chevron" size={15} />
    </button>
  );
}

function VoiceScreen({
  listening,
  speechSupported,
  ttsSupported,
  voiceEnabled,
  onVoiceToggle,
  transcript,
  reply,
  draft,
  customers,
  candidates,
  onListen,
  onPhrase,
  onSelectCustomer,
  onConfirm,
  onCancel,
  onDraftChange,
}: {
  listening: boolean;
  speechSupported: boolean;
  ttsSupported: boolean;
  voiceEnabled: boolean;
  onVoiceToggle: () => void;
  transcript: string;
  reply: string;
  draft: Draft | null;
  customers: Customer[];
  candidates: string[];
  onListen: () => void;
  onPhrase: (phrase: string) => void;
  onSelectCustomer: (id: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onDraftChange: (change: Partial<Draft>) => void;
}) {
  const draftCustomer = customers.find((customer) => customer.id === draft?.customerId);
  const [manualInput, setManualInput] = useState("");
  return (
    <div className="page-content voice-page">
      <div className="voice-page-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" />
            YOUR VOICE-LED KHATA
          </p>
          <h1>Talk to Saathi</h1>
          <p className="welcome-copy">
            Boliye naturally. Entry save karne se pehle aap check karenge.
          </p>
        </div>
        <div className="voice-head-tools">
          {ttsSupported && (
            <button
              type="button"
              className={`voice-toggle ${voiceEnabled ? "voice-toggle-on" : ""}`}
              onClick={onVoiceToggle}
              aria-pressed={voiceEnabled}
            >
              {voiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              Saathi {voiceEnabled ? "bol raha hai" : "chup hai"}
            </button>
          )}
          <span className="demo-status">
            <span />
            {speechSupported ? "Mic ready" : "Interactive demo"}
          </span>
        </div>
      </div>
      <div className="voice-workspace">
        <section className={`voice-console ${listening ? "is-listening" : ""}`}>
          <div className="console-top">
            <span className="console-overline">
              <AudioLines size={14} /> SAATHI · YOUR SHOP ASSISTANT
            </span>
            <span className="console-local">
              {speechSupported ? "HINDI · ENGLISH" : "DEMO MODE"}
            </span>
          </div>
          <div className="assistant-orbit">
            <div className="orbit-line orbit-one" />
            <div className="orbit-line orbit-two" />
            <div className="assistant-core">
              <span className="core-mark">
                D<i />
              </span>
            </div>
            <div className="orbit-dot orbit-dot-one" />
            <div className="orbit-dot orbit-dot-two" />
          </div>
          <p className="listen-title">{listening ? "Sun raha hoon…" : "Kya likhna hai?"}</p>
          <p className="listen-subtitle">
            {listening
              ? "Apni baat poori karke ruk jaayein"
              : "Tap the mic and say it, or pick a phrase below."}
          </p>
          <div
            className={`waveform ${listening ? "waveform-active" : ""}`}
            aria-label={listening ? "Listening" : "Ready to listen"}
          >
            {Array.from({ length: 31 }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    "--bar": `${12 + ((i * 17 + i * i * 3) % 30)}px`,
                    "--delay": `${(i % 9) * 55}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          <Button
            aria-label={listening ? "Stop listening" : "Start voice input"}
            className={`mic-button ${listening ? "mic-on" : ""}`}
            onClick={onListen}
          >
            {listening ? <MicOff size={23} /> : <Mic size={23} />}
          </Button>
          <p className="mic-caption">
            {listening ? "TAP TO FINISH" : speechSupported ? "TAP TO SPEAK" : "TAP A SAMPLE TO TRY"}
          </p>
          <div className="recognition-note">
            <span className="note-dot" />
            {speechSupported
              ? "Speech recognition uses your browser's microphone."
              : "Sample phrases simulate the conversation — no live speech is recorded."}
          </div>
          <div className="manual-command">
            <Input
              aria-label="Type a voice command"
              placeholder="Or type: Ramesh ko 340 udhaar"
              value={manualInput}
              onChange={(event) => setManualInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && manualInput.trim()) {
                  onPhrase(manualInput);
                  setManualInput("");
                }
              }}
            />
            <Button
              aria-label="Send command"
              variant="secondary"
              size="icon"
              onClick={() => {
                if (manualInput.trim()) {
                  onPhrase(manualInput);
                  setManualInput("");
                }
              }}
            >
              <Send size={16} />
            </Button>
          </div>
        </section>
        <section className="conversation-column">
          <div className="demo-phrases">
            <div className="subsection-title">
              <div>
                <p className="eyebrow">
                  <span className="eyebrow-line" />
                  TRY A PHRASE
                </p>
                <h2>Start a conversation</h2>
              </div>
              <span className="step-count">{DEMO_PHRASES.length} DEMO LINES</span>
            </div>
            <div className="phrase-list">
              {DEMO_PHRASES.map((phrase, index) => (
                <Button
                  variant="ghost"
                  className="phrase-button"
                  key={phrase}
                  onClick={() => onPhrase(phrase)}
                >
                  <span className="phrase-index">0{index + 1}</span>
                  <span>{phrase}</span>
                  <ArrowRight size={15} />
                </Button>
              ))}
            </div>
          </div>
          <div className="conversation">
            <div className="subsection-title compact-title">
              <div>
                <p className="eyebrow">
                  <span className="eyebrow-line" />
                  LIVE CONVERSATION
                </p>
                <h2>Saathi sun raha hai</h2>
              </div>
              <span className="conversation-live">
                <i /> LIVE
              </span>
            </div>
            <div className="chat-flow" aria-live="polite">
              {transcript && (
                <div className="chat-message user-message">
                  <span className="chat-label">YOU SAID</span>
                  <p>“{transcript}”</p>
                </div>
              )}
              <div className="chat-message assistant-message">
                <span className="chat-avatar">D</span>
                <div>
                  <span className="chat-label">SAATHI</span>
                  <p>
                    {reply ||
                      "Namaste! Sale ya payment bataiye, main review ke liye tayyar kar deta hoon."}
                  </p>
                </div>
              </div>
            </div>
            {candidates.length > 1 && (
              <div className="customer-choice">
                <p>Do customers ka naam mila. Aap kaun se hain?</p>
                {candidates.map((id) => {
                  const customer = customers.find((item) => item.id === id);
                  return customer ? (
                    <Button
                      key={id}
                      variant="outline"
                      className="candidate-button"
                      onClick={() => onSelectCustomer(id)}
                    >
                      <span className="customer-avatar small-avatar">{customer.initials}</span>
                      <span>
                        <strong>{customer.name}</strong>
                        <small>
                          {customer.area} · {customer.phone}
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </Button>
                  ) : null;
                })}
              </div>
            )}
            {draft && (
              <div className="confirmation-card">
                <div className="confirmation-head">
                  <span>
                    <Check size={15} /> READY TO REVIEW
                  </span>
                  <span className="pending-pill">NOT SAVED</span>
                </div>
                <div className="confirmation-customer">
                  <span className="customer-avatar">{draftCustomer?.initials}</span>
                  <div>
                    <strong>{draftCustomer?.name}</strong>
                    <span>{draftCustomer?.area}</span>
                  </div>
                  <Button
                    aria-label="Cancel this entry"
                    variant="ghost"
                    size="icon"
                    onClick={onCancel}
                  >
                    <X size={17} />
                  </Button>
                </div>
                <div className="confirmation-fields">
                  <label>
                    ENTRY TYPE
                    <select
                      aria-label="Entry type"
                      value={draft.type}
                      onChange={(event) =>
                        onDraftChange({ type: event.target.value as Draft["type"] })
                      }
                    >
                      <option value="credit">Udhaar given</option>
                      <option value="payment">Payment received</option>
                    </select>
                  </label>
                  <label>
                    AMOUNT
                    <input
                      aria-label="Amount in rupees"
                      type="number"
                      min="1"
                      value={draft.amount}
                      onChange={(event) => onDraftChange({ amount: Number(event.target.value) })}
                    />
                  </label>
                </div>
                <div className="confirmation-date">
                  <Clock3 size={14} />
                  Aaj, abhi
                  <span>·</span>Just now
                </div>
                <div className="confirmation-actions">
                  <Button variant="outline" onClick={onCancel}>
                    Cancel
                  </Button>
                  <Button
                    className="confirm-button"
                    disabled={draft.amount <= 0}
                    onClick={onConfirm}
                  >
                    <Check size={16} />
                    Confirm entry
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function KhataScreen({
  customers,
  allCustomers,
  transactions,
  search,
  selectedCustomer,
  customerTransactions,
  onSearch,
  onSelect,
  onBack,
  onTalk,
}: {
  customers: Customer[];
  allCustomers: Customer[];
  transactions: Transaction[];
  search: string;
  selectedCustomer: Customer | null;
  customerTransactions: Transaction[];
  onSearch: (value: string) => void;
  onSelect: (id: string) => void;
  onBack: () => void;
  onTalk: () => void;
}) {
  const aggregateBalance = outstandingTotal(transactions);
  if (selectedCustomer) {
    const balance = balanceForCustomer(transactions, selectedCustomer.id);
    return (
      <div className="page-content khata-page">
        <Button variant="ghost" className="back-link" onClick={onBack}>
          <ArrowLeft size={16} /> All customers
        </Button>
        <div className="customer-detail-head">
          <span className="customer-avatar large-avatar">{selectedCustomer.initials}</span>
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line" />
              CUSTOMER KHATA
            </p>
            <h1>{selectedCustomer.name}</h1>
            <p className="welcome-copy">
              {selectedCustomer.area} <span>·</span> {selectedCustomer.phone}
            </p>
          </div>
          <Button className="talk-button detail-talk" onClick={onTalk}>
            <Mic size={16} />
            Add entry
          </Button>
        </div>
        <section className="balance-band">
          <div>
            <span>CURRENT BALANCE</span>
            <strong>{money(balance)}</strong>
            <p>{balance > 0 ? "Udhaar to collect" : "No outstanding balance"}</p>
          </div>
          <div className="balance-mark">
            <IndianRupee size={25} />
          </div>
        </section>
        <div className="section-header ledger-history-head">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line" />
              TRANSACTION HISTORY
            </p>
            <h2>His khata</h2>
          </div>
          <span className="step-count">{customerTransactions.length} ENTRIES</span>
        </div>
        <div className="transaction-list">
          {customerTransactions.length ? (
            customerTransactions.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                customer={selectedCustomer}
                onClick={() => {}}
              />
            ))
          ) : (
            <div className="empty-transactions">Is customer ka abhi koi entry nahi hai.</div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="page-content khata-page">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" />
            PEOPLE WHO KEEP YOU GOING
          </p>
          <h1>Your customer khata</h1>
          <p className="welcome-copy">Har customer ka hisaab, ek hi jagah.</p>
        </div>
        <Button className="talk-button" onClick={onTalk}>
          <Mic size={16} />
          Add entry
        </Button>
      </div>
      <div className="khata-summary">
        <div>
          <span>TOTAL OUTSTANDING</span>
          <strong>{money(aggregateBalance)}</strong>
        </div>
        <div>
          <span>CUSTOMERS</span>
          <strong>{allCustomers.length}</strong>
        </div>
        <div>
          <span>WITH BALANCE</span>
          <strong>
            {
              allCustomers.filter((customer) => balanceForCustomer(transactions, customer.id) > 0)
                .length
            }
          </strong>
        </div>
      </div>
      <div className="customer-list-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" />
            ALL CUSTOMERS
          </p>
          <h2>Khata list</h2>
        </div>
        <label className="search-control">
          <Search size={16} />
          <Input
            aria-label="Search customers"
            placeholder="Search name or area"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
      </div>
      <div className="customer-list">
        {customers.map((customer) => {
          const balance = balanceForCustomer(transactions, customer.id);
          const count = transactions.filter(
            (transaction) => transaction.customerId === customer.id,
          ).length;
          return (
            <button
              className="customer-row"
              key={customer.id}
              onClick={() => onSelect(customer.id)}
            >
              <span className={`customer-avatar avatar-${customer.id.length % 4}`}>
                {customer.initials}
              </span>
              <span className="customer-row-info">
                <strong>{customer.name}</strong>
                <span>
                  {customer.area} <i>·</i> {count} entries
                </span>
              </span>
              <span className="customer-balance">
                <small>BAKI</small>
                <strong>{money(balance)}</strong>
              </span>
              <ChevronRight size={16} className="row-chevron" />
            </button>
          );
        })}
        {customers.length === 0 && (
          <div className="empty-transactions">Is search se koi customer nahi mila.</div>
        )}
      </div>
    </div>
  );
}

function InsightsScreen({
  data,
  dayTotals,
  outstanding,
  query,
  answer,
  onQueryChange,
  onQuery,
}: {
  data: DemoData;
  dayTotals: { credit: number; payment: number };
  outstanding: number;
  query: string;
  answer: string;
  onQueryChange: (value: string) => void;
  onQuery: (value?: string) => void;
}) {
  const topBalances = [...data.customers]
    .map((customer) => ({ customer, balance: balanceForCustomer(data.transactions, customer.id) }))
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 4);
  const maxBalance = Math.max(...topBalances.map((row) => row.balance), 1);
  const questions = [
    "Aaj kitna udhaar gaya?",
    "Kitna collection hua?",
    "Total baki kitna hai?",
    "Kitne customers hain?",
  ];
  const week = dailySeries(data.transactions, 7);
  const weekCredit = week.reduce((total, point) => total + point.credit, 0);
  const weekPayment = week.reduce((total, point) => total + point.payment, 0);
  const bestDay = week.reduce<DailyPoint | undefined>(
    (best, point) => (!best || point.credit > best.credit ? point : best),
    undefined,
  );

  return (
    <div className="page-content insights-page">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" />A CLEARER PICTURE
          </p>
          <h1>Business insights</h1>
          <p className="welcome-copy">Chhote dukaan decisions, thoda aur aasaan.</p>
        </div>
        <span className="date-button static-date">
          <Clock3 size={15} /> Last 7 days
        </span>
      </div>
      <div className="insight-summary-grid">
        <MetricCard
          label="Udhaar diya"
          amount={dayTotals.credit}
          icon={ArrowUpRight}
          detail="Today"
          tone="terracotta"
        />
        <MetricCard
          label="Paise aaye"
          amount={dayTotals.payment}
          icon={ArrowDownLeft}
          detail="Today"
          tone="sage"
        />
        <MetricCard
          label="Total udhaar baaki"
          amount={outstanding}
          icon={Wallet}
          detail={`${data.customers.length} customers`}
          tone="sage"
        />
      </div>

      <section className="cashflow-card">
        <div className="section-header">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line" />
              LAST 7 DAYS
            </p>
            <h2>Cashflow</h2>
          </div>
          <div className="chart-legend">
            <span>
              <i className="legend-dot credit" />
              Udhaar diya
            </span>
            <span>
              <i className="legend-dot payment" />
              Paise aaye
            </span>
          </div>
        </div>
        <CashflowChart points={week} />
        <div className="cashflow-foot">
          <div>
            <span>7-DAY UDHAAR</span>
            <strong>{money(weekCredit)}</strong>
          </div>
          <div>
            <span>7-DAY COLLECTION</span>
            <strong>{money(weekPayment)}</strong>
          </div>
          <div>
            <span>BEST DAY</span>
            <strong>
              {bestDay?.label} · {money(bestDay?.credit ?? 0)}
            </strong>
          </div>
        </div>
      </section>

      <div className="insight-content-grid">
        <section className="insight-section">
          <div className="section-header">
            <div>
              <p className="eyebrow">
                <span className="eyebrow-line" />
                WHO TO CHECK IN WITH
              </p>
              <h2>Outstanding khata</h2>
            </div>
            <span className="step-count">TOP BALANCES</span>
          </div>
          <div className="balance-list">
            {topBalances.map(({ customer, balance }, index) => (
              <div className="balance-row" key={customer.id}>
                <span className={`rank-number rank-${index}`}>0{index + 1}</span>
                <span className={`customer-avatar avatar-${customer.id.length % 4}`}>
                  {customer.initials}
                </span>
                <span className="balance-person">
                  <strong>{customer.name}</strong>
                  <span>{customer.area}</span>
                  <i>
                    <span style={{ width: `${Math.max(10, (balance / maxBalance) * 100)}%` }} />
                  </i>
                </span>
                <strong className="balance-amount">{money(balance)}</strong>
              </div>
            ))}
            {!topBalances.length && (
              <div className="empty-transactions">
                Abhi koi baki nahi hai. Sab ka hisaab saaf hai.
              </div>
            )}
          </div>
        </section>
        <section className="ask-section">
          <div className="ask-heading">
            <span className="ask-icon">
              <Sparkles size={17} />
            </span>
            <div>
              <p className="eyebrow">ASK YOUR SAATHI</p>
              <h2>Ask your khata</h2>
            </div>
          </div>
          <p className="ask-copy">Aapke hisaab se, seedha jawaab.</p>
          <div className="question-chips">
            {questions.map((question) => (
              <Button
                key={question}
                variant="outline"
                className="question-chip"
                onClick={() => onQuery(question)}
              >
                {question}
                <ArrowRight size={13} />
              </Button>
            ))}
          </div>
          <form
            className="ask-form"
            onSubmit={(event) => {
              event.preventDefault();
              onQuery();
            }}
          >
            <Input
              aria-label="Ask about your business"
              placeholder="Ask anything about your shop…"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
            />
            <Button aria-label="Ask question" size="icon">
              <Send size={16} />
            </Button>
          </form>
          {answer && (
            <div className="answer-box">
              <span className="chat-avatar">D</span>
              <div>
                <span className="chat-label">SAATHI SAYS</span>
                <p>{answer}</p>
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="insights-footnote">
        <CircleHelp size={15} /> Insights are calculated from the entries in this demo khata.
      </div>
    </div>
  );
}

/** Dependency-free bar chart: two bars per day, scaled against the busiest day. */
function CashflowChart({ points }: { points: DailyPoint[] }) {
  const peak = Math.max(1, ...points.map((point) => Math.max(point.credit, point.payment)));
  const scaleMax = Math.max(500, Math.ceil(peak / 500) * 500);
  const height = (value: number) => (value <= 0 ? 0 : Math.max(4, (value / scaleMax) * 100));

  return (
    <div className="cashflow-chart">
      <div className="chart-scale" aria-hidden>
        <span>{money(scaleMax)}</span>
        <span>{money(scaleMax / 2)}</span>
        <span>₹0</span>
      </div>
      <div className="chart-plot">
        <div className="chart-grid" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        <div className="chart-columns">
          {points.map((point) => (
            <div className="chart-column" key={point.key}>
              <div className="bar-pair">
                <div
                  className="chart-bar credit"
                  style={{ height: `${height(point.credit)}%` }}
                  title={`${point.dateLabel} · Udhaar diya ${money(point.credit)}`}
                />
                <div
                  className="chart-bar payment"
                  style={{ height: `${height(point.payment)}%` }}
                  title={`${point.dateLabel} · Paise aaye ${money(point.payment)}`}
                />
              </div>
              <span className="chart-label">{point.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface SpeechRecognitionResultLike {
  0?: { transcript?: string };
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}
