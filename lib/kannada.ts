/**
 * Kannada / Kanglish helpers for the zero-key fallback parser.
 *
 * Kannada script (ಕನ್ನಡ) arrives from Sarvam's codemix mode, Chrome's `kn-IN`
 * recognition, or the shopkeeper typing in the input box. Like Devanagari, it is
 * transliterated to Latin first — exact lexicon hits (numbers, money words,
 * intent words) then a phonetic pass for names — so the Latin-only parser and
 * its regexes keep working untouched. "Kanglish" (Kannada words typed in Latin
 * script) needs no transliteration; those spellings go straight into the
 * parser's word lists.
 */

const KANNADA_DIGITS: Record<string, string> = {
  "೦": "0",
  "೧": "1",
  "೨": "2",
  "೩": "3",
  "೪": "4",
  "೫": "5",
  "೬": "6",
  "೭": "7",
  "೮": "8",
  "೯": "9",
};

/**
 * Whole-word Kannada → the canonical Latin token the parser already knows.
 * Numbers map to their Hinglish spellings so `NUMBER_WORDS` resolves them the
 * same way ("ಒಂದು" → "ek" → 1).
 */
const KANNADA_LEXICON: Record<string, string> = {
  // numbers
  ಒಂದು: "ek",
  ಎರಡು: "do",
  ಮೂರು: "teen",
  ನಾಲ್ಕು: "char",
  ಐದು: "paanch",
  ಆರು: "chhe",
  ಏಳು: "saat",
  ಎಂಟು: "aath",
  ಒಂಬತ್ತು: "nau",
  ಹತ್ತು: "das",
  ಇಪ್ಪತ್ತು: "bees",
  ಮುವತ್ತು: "tees",
  ನಲವತ್ತು: "chalis",
  ಐವತ್ತು: "pachas",
  ಅರವತ್ತು: "saath",
  ಎಪ್ಪತ್ತು: "sattar",
  ಎಂಬತ್ತು: "assi",
  ತೊಂಬತ್ತು: "navbe",
  ನೂರು: "sau",
  ಸಾವಿರ: "hazaar",
  ಲಕ್ಷ: "lakh",
  ಕೋಟಿ: "crore",
  // money + intent words
  ರೂಪಾಯಿ: "rupaye",
  ರೂಪಾಯ: "rupaye",
  ರೂ: "rupaye",
  ಉಧಾರ: "udhaar",
  ಸಾಲ: "saala",
  ಜಮ: "jama",
  ಜಮಾ: "jama",
  ಪಾವತಿ: "paavati",
  ಬಾಕಿ: "baaki",
  ಶೇಷ: "sheesha",
  ಎಷ್ಟು: "eshtu",
  ಎಷ್ಟಿದೆ: "eshtide",
  ಯಾವುದು: "yaavudu",
  ತಪ್ಪು: "tappu",
  ಸರಿ: "sari",
  ರದ್ದು: "raddu",
  ಗ್ರಾಹಕ: "grahaka",
  ಒಟ್ಟು: "ottu",
  ಸಂಗ್ರಹ: "sangraha",
};

const CONSONANTS: Record<string, string> = {
  ಕ: "k",
  ಖ: "kh",
  ಗ: "g",
  ಘ: "gh",
  ಙ: "ng",
  ಚ: "ch",
  ಛ: "chh",
  ಜ: "j",
  ಝ: "jh",
  ಞ: "ny",
  ಟ: "t",
  ಠ: "th",
  ಡ: "d",
  ಢ: "dh",
  ಣ: "n",
  ತ: "t",
  ಥ: "th",
  ದ: "d",
  ಧ: "dh",
  ನ: "n",
  ಪ: "p",
  ಫ: "ph",
  ಬ: "b",
  ಭ: "bh",
  ಮ: "m",
  ಯ: "y",
  ರ: "r",
  ಲ: "l",
  ವ: "v",
  ಶ: "sh",
  ಷ: "sh",
  ಸ: "s",
  ಹ: "h",
  ಳ: "l",
  ಜ಼: "z",
  ಫ಼: "f",
};

/** Matras mirror the Devanagari table so "मीना"/"ಮೀನಾ" transliterate alike. */
const VOWEL_SIGNS: Record<string, string> = {
  "ಾ": "a",
  "ಿ": "i",
  "ೀ": "i",
  "ು": "u",
  "ೂ": "u",
  "ೃ": "ri",
  "ೄ": "ri",
  "ೆ": "e",
  "ೇ": "e",
  "ೈ": "ai",
  "ೊ": "o",
  "ೋ": "o",
  "ೌ": "au",
  "ಂ": "n",
  "ಃ": "h",
  "್": "",
};

const VOWELS: Record<string, string> = {
  ಅ: "a",
  ಆ: "a",
  ಇ: "i",
  ಈ: "i",
  ಉ: "u",
  ಊ: "u",
  ಋ: "ri",
  ಎ: "e",
  ಏ: "e",
  ಐ: "ai",
  ಒ: "o",
  ಓ: "o",
  ಔ: "au",
};

const VIRAMA = "್";

export function hasKannada(text: string) {
  return /[\u0C80-\u0CFF]/.test(text);
}

function transliterateWord(word: string) {
  let out = "";
  let pendingInherentA = false;
  let i = 0;

  while (i < word.length) {
    // Grapheme clusters (ಕ್ಷ, ಶ್ರ) and the two-part nukta letters arrive as
    // multiple code units; consume base + combining marks together.
    const char = word[i] as string;

    if (KANNADA_DIGITS[char]) {
      out += KANNADA_DIGITS[char];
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

export { KANNADA_LEXICON, transliterateWord as transliterateKannadaWord };
