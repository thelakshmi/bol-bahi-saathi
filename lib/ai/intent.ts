import {
  amountQuestion,
  describeReply,
  finalizeIntent,
  parseLocally,
  type ParseContext,
} from "@/lib/parser";
import type { ParsedIntent } from "@/lib/types";

/**
 * Step B — code-mix intent, disambiguation and self-correction.
 *
 * Groq (`qwen/qwen3.8-27b`) in strict JSON mode when a key is present; the
 * deterministic parser in `lib/parser.ts` is both the zero-key fallback and the
 * safety net when the model returns something unusable. The badge and the spoken
 * reply are always built locally so both paths sound identical.
 */

const GROQ_URL = process.env.GROQ_CHAT_URL ?? "https://api.groq.com/openai/v1/chat/completions";

const ACTIONS = [
  "ADD_UDHAAR",
  "RECEIVE_PAYMENT",
  "CORRECT_ENTRY",
  "QUERY_SUMMARY",
  "NEEDS_CLARIFICATION",
  "RETRY",
] as const;

const QUERIES = [
  "today_credit",
  "today_collection",
  "outstanding",
  "customer_count",
  "customer_balance",
  "overview",
] as const;

const SYSTEM_PROMPT = `You are the intent parser for "Dukaan Saathi", a voice ledger for Indian kirana shops.

You receive ONE transcript of code-mixed Hindi/English/Kannada speech (Latin, Devanagari or Kannada script), the shop's customer list, the previous utterance's transaction, and today's totals.

Return ONLY a JSON object with these keys:
{
  "action": "ADD_UDHAAR" | "RECEIVE_PAYMENT" | "CORRECT_ENTRY" | "QUERY_SUMMARY" | "NEEDS_CLARIFICATION" | "RETRY",
  "status": "OK" | "NEEDS_CLARIFICATION" | "RETRY",
  "amount": number | null,          // rupees, integer
  "customerId": string | null,      // must be an id from the customer list
  "candidates": string[],           // ids when action is NEEDS_CLARIFICATION
  "correctedFrom": number | null,   // the retracted amount, if the speaker corrected it
  "query": "today_credit" | "today_collection" | "outstanding" | "customer_count" | "customer_balance" | "overview" | null
}

Rules:
1. "Ramesh ke teen sau chaalis likh do" -> ADD_UDHAAR, amount 340, customerId of the right Ramesh.
2. "Kavita ne 200 jama kiye", "Meena paid 500" -> RECEIVE_PAYMENT.
3. Self-correction: "Ramesh ke 340 likh do... nahi, 430" -> amount 430, correctedFrom 340, action ADD_UDHAAR.
   A standalone correction like "nahi, 430" right after an entry -> CORRECT_ENTRY with correctedFrom set when you know it, else null.
4. Questions such as "Aaj kitna udhaar gaya?", "Total pending kitna hai?" -> QUERY_SUMMARY with the matching query.
5. Two customers share a first name and no locality was spoken -> NEEDS_CLARIFICATION, status NEEDS_CLARIFICATION, candidates = every id that shares that name, amount kept if one was said.
6. Empty, gibberish or unclear -> RETRY, status RETRY, amount null.
7. Spoken numbers must be converted: "teen sau chaalis" = 340, "do hazaar" = 2000, "ನೂರು ಇಪ್ಪತ್ತು" = 120.
8. Only use ids that exist in the customer list. Never invent a customer.`;

function buildUserPrompt(ctx: ParseContext, transcript: string) {
  const customers = ctx.ledger.customers
    .map(
      (customer) =>
        `- id=${customer.id} name=${customer.name} (${customer.nameHi}) locality=${customer.locality} balance=${ctx.ledger.transactions
          .filter((transaction) => transaction.customerId === customer.id)
          .reduce(
            (total, transaction) =>
              total + (transaction.type === "credit" ? transaction.amount : -transaction.amount),
            0,
          )}`,
    )
    .join("\n");

  const recent = ctx.recentTransaction
    ? `Previous transaction (seconds ago): id=${ctx.recentTransaction.id} customerId=${ctx.recentTransaction.customerId} amount=${ctx.recentTransaction.amount} type=${ctx.recentTransaction.type}`
    : "No previous transaction in this session.";

  return `Customers:\n${customers}\n\n${recent}\n\nTranscript: ${JSON.stringify(transcript)}`;
}

export async function parseWithGroq(
  transcript: string,
  ctx: ParseContext,
  signal?: AbortSignal,
): Promise<ParsedIntent | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_INTENT_MODEL ?? "qwen/qwen3.8-27b",
        temperature: 0,
        max_tokens: 320,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(ctx, transcript) },
        ],
      }),
      signal: AbortSignal.any([AbortSignal.timeout(8000), ...(signal ? [signal] : [])]),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return null;

    return validate(JSON.parse(content), ctx);
  } catch {
    return null;
  }
}

/** Accept only a well-formed intent; anything else falls through to the local parser. */
function validate(raw: unknown, ctx: ParseContext): ParsedIntent | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;

  const action = ACTIONS.find((value) => value === data.action);
  if (!action) return null;

  const knownIds = new Set(ctx.ledger.customers.map((customer) => customer.id));
  const customerId =
    typeof data.customerId === "string" && knownIds.has(data.customerId) ? data.customerId : null;
  const amount =
    Number.isFinite(Number(data.amount)) && Number(data.amount) > 0
      ? Math.round(Number(data.amount))
      : null;
  const correctedFrom =
    Number.isFinite(Number(data.correctedFrom)) && Number(data.correctedFrom) > 0
      ? Math.round(Number(data.correctedFrom))
      : null;
  const candidates = Array.isArray(data.candidates)
    ? (data.candidates.filter((id) => typeof id === "string" && knownIds.has(id)) as string[])
    : [];
  const query = QUERIES.find((value) => value === data.query) ?? null;

  // The model must not invent a customer for a write action.
  if ((action === "ADD_UDHAAR" || action === "RECEIVE_PAYMENT") && !customerId) return null;
  if ((action === "ADD_UDHAAR" || action === "RECEIVE_PAYMENT") && !amount) {
    // Customer known, number missing: hold the question like the local parser does.
    const customer = ctx.ledger.customers.find((item) => item.id === customerId);
    return finalizeIntent(
      {
        action,
        status: "NEEDS_CLARIFICATION",
        customerId,
        question: amountQuestion(customer, action === "RECEIVE_PAYMENT"),
      },
      ctx,
    );
  }
  if (action === "CORRECT_ENTRY" && !amount) return null;
  if (action === "NEEDS_CLARIFICATION" && candidates.length < 2) return null;
  if (action === "QUERY_SUMMARY" && !query) return null;

  const status =
    action === "NEEDS_CLARIFICATION" ? "NEEDS_CLARIFICATION" : action === "RETRY" ? "RETRY" : "OK";

  return finalizeIntent(
    {
      action,
      status,
      amount,
      customerId,
      candidates,
      correctedFrom,
      query,
    },
    ctx,
  );
}

/** LLM first, deterministic parser as the guaranteed fallback. */
export async function parseIntent(
  transcript: string,
  ctx: ParseContext,
  signal?: AbortSignal,
): Promise<{ intent: ParsedIntent; provider: "groq" | "local" }> {
  const fromModel = await parseWithGroq(transcript, ctx, signal);
  if (fromModel) return { intent: fromModel, provider: "groq" };
  return { intent: parseLocally(transcript, ctx), provider: "local" };
}

export { describeReply };
