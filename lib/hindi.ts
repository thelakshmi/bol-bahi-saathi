/**
 * Hindi / Hinglish helpers for the zero-key fallback parser.
 *
 * Sarvam's `codemix` mode (and Chrome's `hi-IN` recognition) return Indic words
 * in Devanagari: "रमेश के तीन सौ चालीस". Everything the parser matches on is Latin,
 * so we transliterate first — exact lexicon hits first (numbers, money words,
 * loanwords), then a phonetic Devanagari → Latin transliterator for names.
 *
 * The same pipeline carries Kannada script (`lib/kannada.ts`), so one call to
 * `toLatin` normalises Devanagari, Kannada and Kanglish (Latin) input alike.
 */

import { KANNADA_LEXICON, hasKannada, transliterateKannadaWord } from "@/lib/kannada";

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

/** Whole-word Devanagari → the canonical Latin token the parser knows. */
const DEVANAGARI_LEXICON: Record<string, string> = {
  // numbers
  एक: "ek",
  दो: "do",
  तीन: "teen",
  चार: "char",
  पाँच: "paanch",
  पांच: "paanch",
  छः: "chhe",
  छह: "chhe",
  सात: "saat",
  आठ: "aath",
  नौ: "nau",
  दस: "das",
  ग्यारह: "gyarah",
  बारह: "barah",
  तेरह: "terah",
  पंद्रह: "pandrah",
  बीस: "bees",
  तीस: "tees",
  चालीस: "chalis",
  पचास: "pachas",
  साठ: "saath",
  सत्तर: "sattar",
  अस्सी: "assi",
  नब्बे: "navbe",
  सौ: "sau",
  हज़ार: "hazaar",
  हजार: "hazaar",
  लाख: "lakh",
  करोड़: "crore",
  करोड: "crore",
  // money + intent words
  रुपए: "rupaye",
  रुपये: "rupaye",
  रुपया: "rupaye",
  रूपये: "rupaye",
  रूपए: "rupaye",
  पैसे: "paise",
  उधार: "udhaar",
  उधारा: "udhaar",
  जमा: "jama",
  दिए: "diye",
  दिया: "diya",
  दिये: "diye",
  लिखो: "likho",
  लिख: "likh",
  लिखा: "likha",
  लिखिए: "likhiye",
  नहीं: "nahi",
  नही: "nahi",
  कितना: "kitna",
  कितने: "kitne",
  कुल: "kul",
  आज: "aaj",
  गया: "gaya",
  गई: "gayi",
  किया: "kiya",
  है: "hai",
  हैं: "hain",
  मेरा: "mera",
  आपका: "aapka",
  // loanwords the phonetic pass gets wrong
  स्टेशन: "station",
  रोड: "road",
  मार्केट: "market",
  नगर: "nagar",
  बाजार: "bazaar",
  पेठ: "peth",
  चौक: "chowk",
  स्कूल: "school",
  मंदिर: "mandir",
};

const CONSONANTS: Record<string, string> = {
  क: "k",
  ख: "kh",
  ग: "g",
  घ: "gh",
  ङ: "ng",
  च: "ch",
  छ: "chh",
  ज: "j",
  झ: "jh",
  ञ: "ny",
  ट: "t",
  ठ: "th",
  ड: "d",
  ढ: "dh",
  ण: "n",
  त: "t",
  थ: "th",
  द: "d",
  ध: "dh",
  न: "n",
  प: "p",
  फ: "ph",
  ब: "b",
  भ: "bh",
  म: "m",
  य: "y",
  र: "r",
  ल: "l",
  व: "v",
  श: "sh",
  ष: "sh",
  स: "s",
  ह: "h",
  ज़: "z",
  फ़: "f",
  ड़: "r",
  ढ़: "rh",
};

const VOWEL_SIGNS: Record<string, string> = {
  "ा": "a",
  "ि": "i",
  "ी": "i",
  "ु": "u",
  "ू": "u",
  "ृ": "ri",
  "े": "e",
  "ै": "ai",
  "ो": "o",
  "ौ": "au",
  "ं": "n",
  "ँ": "n",
  "ः": "h",
  "़": "",
  "ॉ": "o",
  "ॅ": "e",
};

const VOWELS: Record<string, string> = {
  अ: "a",
  आ: "a",
  इ: "i",
  ई: "i",
  उ: "u",
  ऊ: "u",
  ऋ: "ri",
  ए: "e",
  ऐ: "ai",
  ओ: "o",
  औ: "au",
  ऑ: "o",
  अं: "n",
  अः: "h",
};

const VIRAMA = "्";

function transliterateWord(word: string) {
  let out = "";
  let pendingInherentA = false;
  let i = 0;

  while (i < word.length) {
    const char = word[i] as string;

    if (DEVANAGARI_DIGITS[char]) {
      out += DEVANAGARI_DIGITS[char];
      i += 1;
      continue;
    }

    const consonant = CONSONANTS[char];
    if (consonant) {
      if (pendingInherentA) out += "a";
      out += consonant;
      pendingInherentA = true;
      i += 1;
      continue;
    }

    const sign = VOWEL_SIGNS[char];
    if (sign !== undefined) {
      // A matra replaces the consonant's inherent "a", which was never emitted.
      pendingInherentA = false;
      out += sign;
      i += 1;
      continue;
    }

    if (char === VIRAMA) {
      pendingInherentA = false;
      i += 1;
      continue;
    }

    const vowel = VOWELS[char];
    if (vowel) {
      pendingInherentA = false;
      out += vowel;
      i += 1;
      continue;
    }

    out += char;
    pendingInherentA = false;
    i += 1;
  }

  if (pendingInherentA) out += "a";
  return out;
}

export function hasDevanagari(text: string) {
  return /[\u0900-\u097F]/.test(text);
}

/** Devanagari or Kannada present — the input needs transliterating. */
function hasIndic(text: string) {
  return hasDevanagari(text) || hasKannada(text);
}

/**
 * Devanagari / Kannada (and their digits) → Latin tokens the parser can match.
 * Per token: strip punctuation around the script run, try the whole-word
 * lexicon, then fall back to the phonetic transliterator for that script.
 */
export function toLatin(text: string): string {
  if (!hasIndic(text)) return text;

  return text
    .split(/(\s+)/)
    .map((token) => {
      if (/^\s+$/.test(token) || !hasIndic(token)) return token;
      const deva = hasDevanagari(token);
      const range = deva ? "\u0900-\u097F" : "\u0C80-\u0CFF";
      const cleaned = token.replace(new RegExp(`^[^${range}\\d]+|[^${range}\\d,।!?]+$`, "gu"), "");
      if (!cleaned) return token;
      let latin: string;
      if (deva) {
        latin =
          DEVANAGARI_LEXICON[cleaned] ??
          DEVANAGARI_LEXICON[transliterateWord(cleaned)] ??
          transliterateWord(cleaned);
      } else {
        latin =
          KANNADA_LEXICON[cleaned] ??
          KANNADA_LEXICON[transliterateKannadaWord(cleaned)] ??
          transliterateKannadaWord(cleaned);
      }
      // Keep whatever surrounded the word — "₹४३०" must become "₹430", not "430".
      return token.replace(cleaned, latin);
    })
    .join("");
}

/* -------------------------------------------------------------------------- */
/* Spoken numbers                                                              */
/* -------------------------------------------------------------------------- */

/** Spoken amount words, Hinglish spellings included. */
const NUMBER_WORDS: Record<string, number> = {
  ek: 1,
  do: 2,
  teen: 3,
  tin: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  chah: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  gyarah: 11,
  barah: 12,
  terah: 13,
  pandrah: 15,
  bees: 20,
  bish: 20,
  tees: 30,
  chalis: 40,
  chaalis: 40,
  chalees: 40,
  pachas: 50,
  pachaas: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
  navbe: 90,
  nabbe: 90,
  sau: 100,
  saikde: 100,
  hazaar: 1000,
  hazar: 1000,
  khazar: 1000,
  lakh: 100_000,
  lac: 100_000,
  crore: 10_000_000,
  // Kanglish — Kannada number words typed in Latin script. Kannada-script
  // forms are lexicon-mapped to the Hinglish spellings above before this map
  // is consulted, so the two spellings never compete.
  ondu: 1,
  eradu: 2,
  mooru: 3,
  naalku: 4,
  aidu: 5,
  aaru: 6,
  elu: 7,
  entu: 8,
  ombattu: 9,
  hattu: 10,
  ippathu: 20,
  muvvattu: 30,
  nalkapattu: 40,
  ainuvattu: 50,
  aipathu: 60,
  yebattu: 70,
  enbattu: 80,
  tombattu: 90,
  nuru: 100,
  savira: 1000,
  laksha: 100_000,
  koti: 10_000_000,
};

function groupToNumber(values: number[]) {
  let total = 0;
  let current = 0;
  for (const value of values) {
    if (value < 10) {
      current = current === 0 ? value : current * 10 + value;
    } else if (value < 100) {
      current += value;
    } else {
      const scale = current === 0 ? 1 : current;
      total += scale * value;
      current = 0;
    }
  }
  return total + current;
}

const CURRENCY_WORDS = new Set([
  "rupee",
  "rupees",
  "rupaye",
  "rupay",
  "rupaiya",
  "rupya",
  "rupayi",
  "rs",
  "paise",
  "paisa",
  "kharcha",
]);

/**
 * Every number spoken or written in the sentence, in order: [340, 430].
 *
 * Tiny number words ("do", "ek") are ordinary Hindi words too, so a lone one
 * only counts when a currency word sits next to it — otherwise "Ramesh ke teen
 * sau chaalis likh do" would end in a stray 2.
 */
export function extractAmounts(text: string): number[] {
  const latin = toLatin(text.toLowerCase());
  const tokens = latin.split(/[^\p{L}\p{N},]+/u).filter(Boolean);
  const amounts: number[] = [];
  let start = 0;
  let group: number[] = [];

  const flush = (endIndex: number) => {
    if (!group.length) return;
    const value = groupToNumber(group);
    const tiny = value < 10 && group.length === 1;
    const nearMoney =
      CURRENCY_WORDS.has(tokens[start - 1] ?? "") || CURRENCY_WORDS.has(tokens[endIndex + 1] ?? "");
    if (value > 0 && (!tiny || nearMoney)) amounts.push(value);
    group = [];
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] as string;
    const numeric = Number(token.replace(/,/g, ""));
    if (/^\d[\d,]*$/.test(token) && Number.isFinite(numeric)) {
      flush(index - 1);
      amounts.push(numeric);
      continue;
    }
    const word = NUMBER_WORDS[token];
    if (word !== undefined) {
      if (!group.length) start = index;
      group.push(word);
      continue;
    }
    flush(index - 1);
  }
  flush(tokens.length - 1);

  return amounts;
}

/** The amount the speaker finally meant (last wins when a correction is present). */
export function primaryAmount(text: string) {
  const amounts = extractAmounts(text);
  return amounts.length ? amounts[amounts.length - 1] : 0;
}
