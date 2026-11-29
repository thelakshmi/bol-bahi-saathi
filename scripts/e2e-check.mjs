/* Ad-hoc end-to-end check of the zero-key voice pipeline (run: node scripts/e2e-check.mjs) */
const URL = "http://localhost:3000/api/voice-transaction";

let ledger;
let pending;

async function say(text, extra = {}) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, ledger, pending, ...extra }),
  });
  const data = await res.json();
  if (data.ledger) ledger = data.ledger;
  pending = undefined;
  const i = data.intent ?? {};
  if (data.ok && i.status === "NEEDS_CLARIFICATION" && (i.amount || i.customerId)) {
    pending = {
      amount: i.amount ?? 0,
      action: i.action === "RECEIVE_PAYMENT" ? "RECEIVE_PAYMENT" : "ADD_UDHAAR",
      correctedFrom: i.correctedFrom ?? null,
      customerId: i.customerId ?? null,
    };
  }
  console.log(
    `\n> ${text}` +
      `\n  action=${i.action} status=${i.status} amount=${i.amount ?? "-"} ` +
      `customer=${i.customerId ?? "-"} badge=${i.badge} brain=${data.intentProvider ?? "?"}` +
      `\n  reply: ${data.reply}` +
      (data.audio?.base64 ? " [Sarvam TTS audio]" : " [speechSynthesis]") +
      (pending ? `\n  pending: ${JSON.stringify(pending)}` : ""),
  );
  return data;
}

console.log("=== 1. ambiguous first name ===");
await say("Ramesh ko 340 udhaar do");

console.log("\n=== 2. answer the locality, amount carried over ===");
await say("Shivaji Nagar waale Ramesh");

console.log("\n=== 3. customer known, amount missing ===");
await say("Meena Devi ko udhaar do");
await say("450");

console.log("\n=== 4. mid-sentence self-correction ===");
await say("Kavita Sharma ko 150 sorry 500 jama kiye");

console.log("\n=== 5. repair the entry just written ===");
await say("nahi, 430");

console.log("\n=== 6. summary questions ===");
await say("Aaj kitna udhaar gaya?");
await say("Meena ka baki kitna hai?");

console.log("\n=== 7. gibberish ===");
await say("xyzzy flurble");

console.log("\n=== 8. Devanagari ===");
await say("सुनीता"); // unknown name in Hindi
await say("मीना को दो सौ रुपये का उधार दो");

console.log("\nDone.");
