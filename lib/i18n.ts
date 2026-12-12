/**
 * Dukaan Saathi UI language — English, Hindi (Hinglish included) and Kannada
 * (Kanglish included).
 *
 * `en` is the source of truth: `hi` and `kn` are typed against its keys, so a
 * missing translation is a compile error. Pure and dependency-free — safe to
 * import from components, hooks, API routes and tests alike.
 *
 * Hinglish is the app's native voice, so the default language is `hi` and its
 * strings match the copy the app shipped with.
 */

export type Lang = "en" | "hi" | "kn";

export const DEFAULT_LANG: Lang = "hi";
export const LANGS: readonly Lang[] = ["en", "hi", "kn"] as const;
export const LANG_LABELS: Record<Lang, string> = {
  en: "English",
  hi: "हिन्दी",
  kn: "ಕನ್ನಡ",
};

/** BCP-47 tag for browser SpeechRecognition / speechSynthesis. */
export const BCP47: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };
/** ISO 639-1 tag for Groq Whisper. */
export const WHISPER_LANG: Record<Lang, string> = { en: "en", hi: "hi", kn: "kn" };
/** Sarvam STT/TTS `language_code`. */
export const SARVAM_LANG: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };
/** Intl locale for dates and numbers. */
export const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "hi" || value === "kn";
}

const en = {
  /* common */
  "common.dismiss": "Dismiss",
  "common.customer": "Customer",
  "common.undo": "Undo",
  "common.refresh": "Refresh",

  /* login */
  "auth.brand": "Dukaan Saathi",
  "auth.tagline": "Aap boliye, Saathi likhega.",
  "auth.checking": "Checking your account…",
  "auth.signIn": "Sign in",
  "auth.signUp": "Create account",
  "auth.email": "Email",
  "auth.emailPh": "shop@example.com",
  "auth.password": "Password",
  "auth.passwordPh": "At least 6 characters",
  "auth.langLabel": "App language",
  "auth.submitSignIn": "Open my khata",
  "auth.submitSignUp": "Create account & open khata",
  "auth.newHere": "New shop? Create an account",
  "auth.haveAccount": "Already have an account? Sign in",
  "auth.demo": "Continue with the demo shop",
  "auth.demoNote": "No server needed — this demo account lives in this browser only.",
  "auth.confirmSent": "Check your email to confirm, then sign in.",
  "auth.signOutAria": "Sign out",
  "auth.errEmail": "Enter a valid email address.",
  "auth.errPassword": "Password must be at least 6 characters.",
  "auth.errCreds": "Email or password is wrong.",
  "auth.errTaken": "That email already has an account — sign in instead.",
  "auth.errNotConfirmed": "Confirm your email first, then sign in.",
  "auth.errNetwork": "Couldn't reach the server — check the internet and try again.",
  "auth.errGeneric": "Something went wrong — please try again.",

  /* header */
  "header.open": "Store Open",
  "header.lockOn": "Voice Lock: Active",
  "header.lockOff": "Voice Lock: Off",
  "header.lockHint": "Voice Lock keeps the mic ready. Turn it off to mute the mic.",
  "header.langAria": "Language",

  /* summary card */
  "summary.outstanding": "Pending udhaar",
  "summary.todayCredit": "Today's udhaar",
  "summary.todayPayment": "Today's collection",
  "summary.aria": "Today's summary",

  /* main screen */
  "app.loading": "Opening the khata…",
  "app.noticeOffline":
    "Can't reach Supabase — check the internet or SUPABASE_URL. The khata keeps running in this browser meanwhile.",
  "app.noticeSchema":
    "Supabase keys found, but the database isn't ready — paste supabase/schema.sql into the Supabase SQL editor and run it.",
  "app.noticeSeed": "No ledger from the server — running with the demo seed.",
  "app.processing": "Thinking…",
  "app.listening": "Listening…",
  "app.listeningN": "Listening… {n}s",
  "app.locked": "Voice lock off",
  "app.noMic": "No mic found — type instead",
  "app.tapSpeak": "Tap to Speak",
  "app.khata": "Khata",
  "app.khataSub": "{amount} due · {with} of {total} people",
  "app.add": "Add",
  "app.today": "Today",
  "app.todayEmpty": "No entries today yet.",
  "app.footerLive": "Live ledger · Supabase",
  "app.footerLocal": "Demo khata · saved in this browser",
  "app.undoOk": "Entry taken back.",
  "app.undoFail": "Couldn't undo — try again.",
  "app.undoSpoken": "Alright, the entry has been taken back.",
  "app.customerOpened": "{name}'s khata is open.",
  "app.errPipeline": "Voice pipeline failed — try again.",

  /* khata list */
  "khata.new": "new khata",
  "khata.due": "due",
  "khata.clear": "clear",
  "khata.recent": "Recent entries",
  "khata.empty": "No entries yet.",

  /* add sheet */
  "add.dialogAria": "Add a new customer or entry",
  "add.tabCustomer": "Customer",
  "add.tabEntry": "Entry",
  "add.close": "Close",
  "add.namePh": "Name — like Sunita Devi",
  "add.localityPh": "Locality (optional)",
  "add.phonePh": "Mobile number",
  "add.openKhata": "Open the khata",
  "add.opening": "Adding…",
  "add.errName": "Please type a name.",
  "add.errPhone": "Enter a 10-digit mobile number.",
  "add.pickCustomer": "Pick a customer…",
  "add.errCustomer": "Which customer?",
  "add.amountPh": "How many rupees?",
  "add.errAmount": "Enter the amount.",
  "add.typeCredit": "Udhaar (gave)",
  "add.typePayment": "Jama (got)",
  "add.notePh": "Note (optional) — like 'Dahi 2 packets'",
  "add.submitEntry": "Write it in the khata",
  "add.writing": "Writing…",
  "add.errSave": "Couldn't save.",
  "add.errEntry": "Couldn't save the entry.",

  /* action bar */
  "bar.draftPh": "Or type here…",
  "bar.draftAria": "Type your entry here",
  "bar.sendAria": "Send what you typed",
  "bar.soundOnTitle": "Saathi is speaking — tap to mute",
  "bar.soundOffTitle": "Saathi is quiet — tap to hear",
  "bar.micRecordingAria": "Recording — tap to finish",
  "bar.micStartAria": "Start voice entry",
  "bar.micMutedAria": "Mic muted by voice lock",
  "bar.focusBoxAria": "Want to type? Go to the box",

  /* confirm sheet */
  "confirm.credit": "Udhaar written",
  "confirm.payment": "Payment received",
  "confirm.balance": "total due {amount}",

  /* transcript card */
  "transcript.noAudio": "Nothing was heard.",
  "transcript.replay": "Play",
  "transcript.dismissAria": "Dismiss transcript",
  "transcript.modelLocal": "local rules",
  "tr.udhaar": "Udhaar +{amount}",
  "tr.jama": "Jama −{amount}",
  "tr.corrected": "Self-Corrected → {amount}",
  "tr.correctedTo": "Corrected {from} → {to}",
  "tr.summary": "Summary",
  "tr.matches": "{n} matches",
  "tr.whichCustomer": "Which customer?",
  "tr.amountQ": "Amount?",
  "tr.needsClarification": "Needs Clarification",
  "tr.lowConfidence": "Low Confidence",
  "tr.didntHear": "Didn't hear",
  "stt.fail": "STT fail",
  "stt.silent": "Mic silent",
  "stt.noKey": "No key",
  "stt.noAudio": "No audio",
  "stt.error": "Error",

  /* voice pipeline */
  "hook.lockNotice": "Voice lock is on — tap the pill in the header to unlock the mic.",
  "hook.noRecognition": "This browser has no speech recognition — tap a sample chip below.",
  "hook.retryNotice": "Say it once more — now listening through the browser.",
  "hook.pipelineFail": "Voice pipeline failed — try again.",
  "hook.errTemplate": "Pipeline error: {message}",
  "hook.errGenericPipeline": "Voice pipeline failed. Try again.",
  "hook.errShort": "Recording too short — hold the mic a little longer.",
  "hook.errSilent": "No sound recorded — check the mic device or permission, then speak again.",
  "hook.errSend": "Couldn't send the recording — try again.",
  "hook.errPerm": "Microphone permission needed — allow the microphone in your browser.",
  "hook.errNoDevice": "No microphone found — check your device.",
  "hook.errNetwork": "Couldn't reach the speech service — check the internet, or type instead.",
  "hook.errNoSpeech": "Couldn't understand — speak near the mic and try again, or type instead.",
  "hook.errUnsupported": "No speech recognition in this browser — type below instead.",
  "hook.errGeneric": "Couldn't understand — speak again and try, or type instead.",
  "hook.errStart": "Mic couldn't start — try again.",

  /* relative dates */
  "rel.now": "just now",
  "rel.m": "{n}m ago",
  "rel.h": "{n}h ago",
  "rel.d": "{n}d ago",
  "dt.today": "Today, {time}",
  "dt.yesterday": "Yesterday, {time}",
} as const;

export type StringKey = keyof typeof en;

const hi: Record<StringKey, string> = {
  "common.dismiss": "बंद करें",
  "common.customer": "ग्राहक",
  "common.undo": "वापस",
  "common.refresh": "रिफ्रेश",

  /* login */
  "auth.brand": "दुकान साथी",
  "auth.tagline": "आप बोलिए, साथी लिखेगा।",
  "auth.checking": "आपका खाता देख रहे हैं…",
  "auth.signIn": "साइन इन",
  "auth.signUp": "खाता बनाएँ",
  "auth.email": "ईमेल",
  "auth.emailPh": "dukaan@example.com",
  "auth.password": "पासवर्ड",
  "auth.passwordPh": "कम से कम 6 अक्षर",
  "auth.langLabel": "ऐप की भाषा",
  "auth.submitSignIn": "मेरा खाता खोलें",
  "auth.submitSignUp": "खाता बनाएँ और खोलें",
  "auth.newHere": "नई दुकान? खाता बनाएँ",
  "auth.haveAccount": "पहले से खाता है? साइन इन करें",
  "auth.demo": "डेमो दुकान के साथ जारी रखें",
  "auth.demoNote": "सर्वर की ज़रूरत नहीं — यह डेमो खाता सिर्फ़ इसी ब्राउज़र में रहता है।",
  "auth.confirmSent": "ईमेल कन्फर्म करें, फिर साइन इन करें।",
  "auth.signOutAria": "साइन आउट",
  "auth.errEmail": "सही ईमेल पता लिखें।",
  "auth.errPassword": "पासवर्ड कम से कम 6 अक्षर का हो।",
  "auth.errCreds": "ईमेल या पासवर्ड ग़लत है।",
  "auth.errTaken": "इस ईमेल का खाता पहले से है — साइन इन करें।",
  "auth.errNotConfirmed": "पहले ईमेल कन्फर्म करें, फिर साइन इन करें।",
  "auth.errNetwork": "सर्वर तक नहीं पहुँच सका — इंटरनेट चेक करके दोबारा कोशिश करें।",
  "auth.errGeneric": "कुछ गड़बड़ हुई — दोबारा कोशिश करें।",

  "header.open": "दुकान खुली",
  "header.lockOn": "वॉइस लॉक: चालू",
  "header.lockOff": "वॉइस लॉक: बंद",
  "header.lockHint": "वॉइस लॉक माइक को तैयार रखता है। माइक बंद करने के लिए इसे बंद करें।",
  "header.langAria": "भाषा",

  "summary.outstanding": "बाकी उधार",
  "summary.todayCredit": "आज उधार",
  "summary.todayPayment": "आज जमा",
  "summary.aria": "आज का हिसाब",

  "app.loading": "खाता खुल रहा है…",
  "app.noticeOffline":
    "Supabase तक नहीं पहुँचा — इंटरनेट या SUPABASE_URL चेक करें। तब तक खाता इसी ब्राउज़र में चल रहा है।",
  "app.noticeSchema":
    "Supabase keys मिल गईं, पर database तैयार नहीं — supabase/schema.sql को Supabase SQL editor में paste करके चलाएँ।",
  "app.noticeSeed": "Server से ledger नहीं मिला — demo seed के साथ चल रहा है।",
  "app.processing": "सोच रहा हूँ…",
  "app.listening": "सुन रहा हूँ…",
  "app.listeningN": "सुन रहा हूँ… {n}s",
  "app.locked": "वॉइस लॉक बंद",
  "app.noMic": "माइक नहीं मिला — लिख कर भेजें",
  "app.tapSpeak": "बोलने के लिए दबाएँ",
  "app.khata": "खाता",
  "app.khataSub": "{amount} बाकी · {total} में से {with} पर",
  "app.add": "जोड़ें",
  "app.today": "आज",
  "app.todayEmpty": "आज अभी कोई एंट्री नहीं।",
  "app.footerLive": "लाइव खाता · Supabase",
  "app.footerLocal": "डेमो खाता · इसी ब्राउज़र में सेव",
  "app.undoOk": "एंट्री वापस ले ली गई।",
  "app.undoFail": "Undo नहीं हो पाया — दोबारा try करें।",
  "app.undoSpoken": "ठीक है, एंट्री वापस ले ली।",
  "app.customerOpened": "{name} का खाता खुल गया।",
  "app.errPipeline": "वॉइस पाइपलाइन fail — दोबारा try करें।",

  "khata.new": "नई खाता",
  "khata.due": "बाकी",
  "khata.clear": "साफ़",
  "khata.recent": "हाल की एंट्री",
  "khata.empty": "अभी कोई एंट्री नहीं।",

  "add.dialogAria": "नया ग्राहक या एंट्री जोड़ें",
  "add.tabCustomer": "ग्राहक",
  "add.tabEntry": "एंट्री",
  "add.close": "बंद करें",
  "add.namePh": "नाम — जैसे सुनीता देवी",
  "add.localityPh": "मोहल्ला (वैकल्पिक)",
  "add.phonePh": "मोबाइल नंबर",
  "add.openKhata": "खाता खोल दो",
  "add.opening": "जोड़ रहे हैं…",
  "add.errName": "नाम तो लिखिए।",
  "add.errPhone": "10-digit मोबाइल नंबर डालिए।",
  "add.pickCustomer": "ग्राहक चुनिए…",
  "add.errCustomer": "कौन सा ग्राहक?",
  "add.amountPh": "कितने रुपये?",
  "add.errAmount": "रकम डालिए।",
  "add.typeCredit": "उधार (दिया)",
  "add.typePayment": "जमा (मिल गया)",
  "add.notePh": "नोट (वैकल्पिक) — जैसे 'दही 2 पैकेट'",
  "add.submitEntry": "खाते में लिखो",
  "add.writing": "लिखा जा रहा है…",
  "add.errSave": "सेव नहीं हो पाया।",
  "add.errEntry": "एंट्री सेव नहीं हुई।",

  "bar.draftPh": "या यहाँ लिखिए…",
  "bar.draftAria": "अपनी एंट्री यहाँ लिखें",
  "bar.sendAria": "लिखा हुआ भेजें",
  "bar.soundOnTitle": "साथी बोल रहा है — बंद करें",
  "bar.soundOffTitle": "साथी चुप है — सुनाइए",
  "bar.micRecordingAria": "रिकॉर्ड हो रहा है — खत्म करने के लिए दबाएँ",
  "bar.micStartAria": "वॉइस एंट्री शुरू करें",
  "bar.micMutedAria": "वॉइस लॉक से माइक बंद",
  "bar.focusBoxAria": "लिखना है? बॉक्स पर आएँ",

  "confirm.credit": "उधार लिखा गया",
  "confirm.payment": "भुगतान जमा हुआ",
  "confirm.balance": "कुल बाकी {amount}",

  "transcript.noAudio": "कुछ सुनाई नहीं दिया।",
  "transcript.replay": "सुनाओ",
  "transcript.dismissAria": "ट्रांस्क्रिप्ट बंद करें",
  "transcript.modelLocal": "लोकल नियम",
  "tr.udhaar": "उधार +{amount}",
  "tr.jama": "जमा −{amount}",
  "tr.corrected": "सुधार → {amount}",
  "tr.correctedTo": "सुधार {from} → {to}",
  "tr.summary": "सार",
  "tr.matches": "{n} मैच",
  "tr.whichCustomer": "कौन सा ग्राहक?",
  "tr.amountQ": "रकम?",
  "tr.needsClarification": "स्पष्ट करें",
  "tr.lowConfidence": "कम भरोसा",
  "tr.didntHear": "सुनाई नहीं दिया",
  "stt.fail": "STT फेल",
  "stt.silent": "माइक चुप",
  "stt.noKey": "की नहीं",
  "stt.noAudio": "आवाज़ नहीं",
  "stt.error": "त्रुटि",

  "hook.lockNotice": "वॉइस लॉक चालू है — माइक खोलने के लिए हेडर की पिल टैप करें।",
  "hook.noRecognition": "इस ब्राउज़र में speech recognition नहीं है — नीचे का sample chip टैप करें।",
  "hook.retryNotice": "एक बार और बोलिए — अब मैं ब्राउज़र से सुन रहा हूँ।",
  "hook.pipelineFail": "वॉइस पाइपलाइन fail — दोबारा try करें।",
  "hook.errTemplate": "पाइपलाइन त्रुटि: {message}",
  "hook.errGenericPipeline": "वॉइस पाइपलाइन fail। दोबारा करें।",
  "hook.errShort": "रिकॉर्डिंग बहुत छोटी — माइक थोड़ी देर दबाए रखें।",
  "hook.errSilent": "आवाज़ रिकॉर्ड नहीं हुई — माइक डिवाइस या permission चेक करें, फिर से बोलें।",
  "hook.errSend": "रिकॉर्डिंग नहीं भेजी जा सकी — दोबारा करें।",
  "hook.errPerm": "माइक की permission चाहिए — ब्राउज़र में microphone allow करें।",
  "hook.errNoDevice": "कोई microphone नहीं मिला — डिवाइस चेक करें।",
  "hook.errNetwork": "speech service तक नहीं पहुँचा — इंटरनेट चेक करें, या लिख कर भेजें।",
  "hook.errNoSpeech": "समझ नहीं आया — माइक के पास बोल कर दोबारा करें, या लिख कर भेजें।",
  "hook.errUnsupported": "इस ब्राउज़र में speech recognition नहीं — नीचे लिख कर भेजें।",
  "hook.errGeneric": "समझ नहीं आया — दोबारा बोल कर try करें, या लिख कर भेजें।",
  "hook.errStart": "माइक start नहीं हुआ — दोबारा करें।",

  "rel.now": "अभी",
  "rel.m": "{n}m पहले",
  "rel.h": "{n}h पहले",
  "rel.d": "{n}d पहले",
  "dt.today": "आज, {time}",
  "dt.yesterday": "कल, {time}",
};

const kn: Record<StringKey, string> = {
  "common.dismiss": "ಮರೆಮಾಡಿ",
  "common.customer": "ಗ್ರಾಹಕ",
  "common.undo": "ಹಿಂತೆಗೆ",
  "common.refresh": "ರೀಫ್ರೆಶ್",

  /* login */
  "auth.brand": "ದುಕಾನ್ ಸಾಥಿ",
  "auth.tagline": "ನೀವು ಹೇಳಿ, ಸಾಥಿ ಬರೆಯುತ್ತಾನೆ.",
  "auth.checking": "ನಿಮ್ಮ ಖಾತೆ ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇನೆ…",
  "auth.signIn": "ಸೈನ್ ಇನ್",
  "auth.signUp": "ಖಾತೆ ರಚಿಸಿ",
  "auth.email": "ಇಮೇಲ್",
  "auth.emailPh": "dukaan@example.com",
  "auth.password": "ಪಾಸ್‌ವರ್ಡ್",
  "auth.passwordPh": "ಕನಿಷ್ಠ 6 ಅಕ್ಷರ",
  "auth.langLabel": "ಆ್ಯಪ್ ಭಾಷೆ",
  "auth.submitSignIn": "ನನ್ನ ಖಾತೆ ತೆರೆಯಿರಿ",
  "auth.submitSignUp": "ಖಾತೆ ರಚಿಸಿ, ತೆರೆಯಿರಿ",
  "auth.newHere": "ಹೊಸ ಅಂಗಡಿ? ಖಾತೆ ರಚಿಸಿ",
  "auth.haveAccount": "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯಾ? ಸೈನ್ ಇನ್ ಮಾಡಿ",
  "auth.demo": "ಡೆಮೊ ಅಂಗಡಿಯೊಂದಿಗೆ ಮುಂದುವರಿಯಿರಿ",
  "auth.demoNote": "ಸರ್ವರ್ ಬೇಡ — ಈ ಡೆಮೊ ಖಾತೆ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ ಇರುತ್ತದೆ.",
  "auth.confirmSent": "ಇಮೇಲ್ ದೃಢೀಕರಿಸಿ, ನಂತರ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
  "auth.signOutAria": "ಸೈನ್ ಔಟ್",
  "auth.errEmail": "ಸರಿಯಾದ ಇಮೇಲ್ ವಿಳಾಸ ನಮೂದಿಸಿ.",
  "auth.errPassword": "ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 6 ಅಕ್ಷರದ್ದಾಗಿರಬೇಕು.",
  "auth.errCreds": "ಇಮೇಲ್ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ತಪ್ಪಾಗಿದೆ.",
  "auth.errTaken": "ಈ ಇಮೇಲ್‌ನ ಖಾತೆ ಈಗಾಗಲೇ ಇದೆ — ಸೈನ್ ಇನ್ ಮಾಡಿ.",
  "auth.errNotConfirmed": "ಮೊದಲು ಇಮೇಲ್ ದೃಢೀಕರಿಸಿ, ನಂತರ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
  "auth.errNetwork": "ಸರ್ವರ್ ತಲುಪಲಾಗಲಿಲ್ಲ — ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "auth.errGeneric": "ಏನೋ ತೊಂದರೆಯಾಯಿತು — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",

  "header.open": "ಅಂಗಡಿ ತೆರೆದಿದೆ",
  "header.lockOn": "ವಾಯ್ಸ್ ಲಾಕ್: ಆನ್",
  "header.lockOff": "ವಾಯ್ಸ್ ಲಾಕ್: ಆಫ್",
  "header.lockHint": "ವಾಯ್ಸ್ ಲಾಕ್ ಮೈಕ್ ಸಿದ್ಧವಾಗಿಡುತ್ತದೆ. ಮೈಕ್ ಮೌನಗೊಳಿಸಲು ಅದನ್ನು ಆಫ್ ಮಾಡಿ.",
  "header.langAria": "ಭಾಷೆ",

  "summary.outstanding": "ಬಾಕಿ ಉಧಾರ",
  "summary.todayCredit": "ಇಂದು ಉಧಾರ",
  "summary.todayPayment": "ಇಂದು ಜಮ",
  "summary.aria": "ಇಂದಿನ ಸಾರಾಂಶ",

  "app.loading": "ಖಾತೆ ತೆರೆಯುತ್ತಿದೆ…",
  "app.noticeOffline":
    "Supabase ತಲುಪಲಾಗುತ್ತಿಲ್ಲ — ಇಂಟರ್ನೆಟ್ ಅಥವಾ SUPABASE_URL ಪರಿಶೀಲಿಸಿ. ಅಲ್ಲಿಯವರೆಗೆ ಖಾತೆ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ನಡೆಯುತ್ತಿದೆ.",
  "app.noticeSchema":
    "Supabase ಕೀಗಳು ಸಿಕ್ಕಿವೆ, ಆದರೆ ಡೇಟಾಬೇಸ್ ಸಿದ್ಧವಿಲ್ಲ — supabase/schema.sql ಅನ್ನು Supabase SQL ಎಡಿಟರ್‌ನಲ್ಲಿ ಅಂಟಿಸಿ ಚಲಾಯಿಸಿ.",
  "app.noticeSeed": "ಸರ್ವರ್‌ನಿಂದ ಲೆಡ್ಜರ್ ಸಿಗಲಿಲ್ಲ — ಡೆಮೊ ಸೀಡ್‌ನೊಂದಿಗೆ ನಡೆಯುತ್ತಿದೆ.",
  "app.processing": "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ…",
  "app.listening": "ಕೇಳುತ್ತಿದ್ದೇನೆ…",
  "app.listeningN": "ಕೇಳುತ್ತಿದ್ದೇನೆ… {n}s",
  "app.locked": "ವಾಯ್ಸ್ ಲಾಕ್ ಆಫ್",
  "app.noMic": "ಮೈಕ್ ಸಿಗಲಿಲ್ಲ — ಟೈಪ್ ಮಾಡಿ ಕಳುಹಿಸಿ",
  "app.tapSpeak": "ಮಾತನಾಡಲು ಟ್ಯಾಪ್ ಮಾಡಿ",
  "app.khata": "ಖಾತೆ",
  "app.khataSub": "{amount} ಬಾಕಿ · {total} ರಲ್ಲಿ {with} ಜನ",
  "app.add": "ಸೇರಿಸಿ",
  "app.today": "ಇಂದು",
  "app.todayEmpty": "ಇಂದು ಇನ್ನೂ ಯಾವುದೇ ನಮೂದು ಇಲ್ಲ.",
  "app.footerLive": "ಲೈವ್ ಖಾತೆ · Supabase",
  "app.footerLocal": "ಡೆಮೊ ಖಾತೆ · ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ",
  "app.undoOk": "ನಮೂದು ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ.",
  "app.undoFail": "ಹಿಂತೆಗೆಯಲಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "app.undoSpoken": "ಸರಿ, ನಮೂದನ್ನು ಹಿಂತೆಗೆದುಕೊಂಡಿದ್ದೇನೆ.",
  "app.customerOpened": "{name} ಅವರ ಖಾತೆ ತೆರೆಯಲಾಗಿದೆ.",
  "app.errPipeline": "ವಾಯ್ಸ್ ಪೈಪ್‌ಲೈನ್ ವಿಫಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",

  "khata.new": "ಹೊಸ ಖಾತೆ",
  "khata.due": "ಬಾಕಿ",
  "khata.clear": "ಸ್ವಚ್ಛ",
  "khata.recent": "ಇತ್ತೀಚಿನ ನಮೂದುಗಳು",
  "khata.empty": "ಇನ್ನೂ ಯಾವುದೇ ನಮೂದು ಇಲ್ಲ.",

  "add.dialogAria": "ಹೊಸ ಗ್ರಾಹಕ ಅಥವಾ ನಮೂದು ಸೇರಿಸಿ",
  "add.tabCustomer": "ಗ್ರಾಹಕ",
  "add.tabEntry": "ನಮೂದು",
  "add.close": "ಮುಚ್ಚಿ",
  "add.namePh": "ಹೆಸರು — ಉದಾ: ಸುನೀತಾ ದೇವಿ",
  "add.localityPh": "ಗಲ್ಲಿ (ಐಚ್ಛಿಕ)",
  "add.phonePh": "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
  "add.openKhata": "ಖಾತೆ ತೆರೆಯಿರಿ",
  "add.opening": "ಸೇರಿಸಲಾಗುತ್ತಿದೆ…",
  "add.errName": "ಹೆಸರು ಬರೆಯಿರಿ.",
  "add.errPhone": "10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಹಾಕಿ.",
  "add.pickCustomer": "ಗ್ರಾಹಕ ಆಯ್ಕೆ ಮಾಡಿ…",
  "add.errCustomer": "ಯಾವ ಗ್ರಾಹಕ?",
  "add.amountPh": "ಎಷ್ಟು ರೂಪಾಯಿ?",
  "add.errAmount": "ಮೊತ್ತ ಹಾಕಿ.",
  "add.typeCredit": "ಉಧಾರ (ಕೊಟ್ಟಿದ್ದು)",
  "add.typePayment": "ಜಮ (ಸಿಕ್ಕಿದ್ದು)",
  "add.notePh": "ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ) — ಉದಾ: 'ದಹಿ 2 ಪ್ಯಾಕೆಟ್'",
  "add.submitEntry": "ಖಾತೆಯಲ್ಲಿ ಬರೆಯಿರಿ",
  "add.writing": "ಬರೆಯಲಾಗುತ್ತಿದೆ…",
  "add.errSave": "ಉಳಿಸಲಾಗಲಿಲ್ಲ.",
  "add.errEntry": "ನಮೂದು ಉಳಿಸಲಾಗಲಿಲ್ಲ.",

  "bar.draftPh": "ಅಥವಾ ಇಲ್ಲಿ ಬರೆಯಿರಿ…",
  "bar.draftAria": "ನಿಮ್ಮ ನಮೂದು ಇಲ್ಲಿ ಬರೆಯಿರಿ",
  "bar.sendAria": "ಟೈಪ್ ಮಾಡಿದ್ದನ್ನು ಕಳುಹಿಸಿ",
  "bar.soundOnTitle": "ಸಾಥಿ ಮಾತನಾಡುತ್ತಿದ್ದಾನೆ — ಸದ್ದು ನಿಲ್ಲಿಸಿ",
  "bar.soundOffTitle": "ಸಾಥಿ ಸುಮ್ಮನಿದ್ದಾನೆ — ಕೇಳಿ",
  "bar.micRecordingAria": "ದಾಖಲಾಗುತ್ತಿದೆ — ಮುಗಿಸಲು ಟ್ಯಾಪ್ ಮಾಡಿ",
  "bar.micStartAria": "ವಾಯ್ಸ್ ನಮೂದು ಪ್ರಾರಂಭಿಸಿ",
  "bar.micMutedAria": "ವಾಯ್ಸ್ ಲಾಕ್‌ನಿಂದ ಮೈಕ್ ಮೌನ",
  "bar.focusBoxAria": "ಟೈಪ್ ಮಾಡಬೇಕೇ? ಬಾಕ್ಸ್‌ಗೆ ಬನ್ನಿ",

  "confirm.credit": "ಉಧಾರ ಬರೆಯಲಾಗಿದೆ",
  "confirm.payment": "ಪಾವತಿ ಜಮ ಆಯಿತು",
  "confirm.balance": "ಒಟ್ಟು ಬಾಕಿ {amount}",

  "transcript.noAudio": "ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ.",
  "transcript.replay": "ಕೇಳಿಸಿ",
  "transcript.dismissAria": "ಟ್ರಾನ್ಸ್ಕ್ರಿಪ್ಟ್ ಮರೆಮಾಡಿ",
  "transcript.modelLocal": "ಲೋಕಲ್ ನಿಯಮ",
  "tr.udhaar": "ಉಧಾರ +{amount}",
  "tr.jama": "ಜಮ −{amount}",
  "tr.corrected": "ಸರಿಪಡಿಸಲಾಗಿದೆ → {amount}",
  "tr.correctedTo": "ಸರಿಪಡಿಸಲಾಗಿದೆ {from} → {to}",
  "tr.summary": "ಸಾರಾಂಶ",
  "tr.matches": "{n} ಹೊಂದಾಣಿಕೆ",
  "tr.whichCustomer": "ಯಾವ ಗ್ರಾಹಕ?",
  "tr.amountQ": "ಮೊತ್ತ?",
  "tr.needsClarification": "ಸ್ಪಷ್ಟಪಡಿಸಬೇಕು",
  "tr.lowConfidence": "ಕಡಿಮೆ ನಂಬಿಕೆ",
  "tr.didntHear": "ಕೇಳಿಸಲಿಲ್ಲ",
  "stt.fail": "STT ವಿಫಲ",
  "stt.silent": "ಮೈಕ್ ಮೌನ",
  "stt.noKey": "ಕೀ ಸಿಗಲಿಲ್ಲ",
  "stt.noAudio": "ಆಡಿಯೋ ಇಲ್ಲ",
  "stt.error": "ದೋಷ",

  "hook.lockNotice": "ವಾಯ್ಸ್ ಲಾಕ್ ಆನ್ ಇದೆ — ಮೈಕ್ ತೆರೆಯಲು ಹೆಡರ್‌ನ ಪಿಲ್ ಟ್ಯಾಪ್ ಮಾಡಿ.",
  "hook.noRecognition": "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ speech recognition ಇಲ್ಲ — ಕೆಳಗಿನ sample chip ಟ್ಯಾಪ್ ಮಾಡಿ.",
  "hook.retryNotice": "ಇನ್ನೊಮ್ಮೆ ಮಾತನಾಡಿ — ಈಗ ಬ್ರೌಸರ್‌ನಿಂದ ಕೇಳುತ್ತಿದ್ದೇನೆ.",
  "hook.pipelineFail": "ವಾಯ್ಸ್ ಪೈಪ್‌ಲೈನ್ ವಿಫಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "hook.errTemplate": "ಪೈಪ್‌ಲೈನ್ ದೋಷ: {message}",
  "hook.errGenericPipeline": "ವಾಯ್ಸ್ ಪೈಪ್‌ಲೈನ್ ವಿಫಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "hook.errShort": "ರೆಕಾರ್ಡಿಂಗ್ ತುಂಬಾ ಚಿಕ್ಕದು — ಮೈಕ್ ಸ್ವಲ್ಪ ಹೊತ್ತು ಹಿಡಿಯಿರಿ.",
  "hook.errSilent": "ಧ್ವನಿ ದಾಖಲಾಗಿಲ್ಲ — ಮೈಕ್ ಡಿವೈಸ್ ಅಥವಾ ಅನುಮತಿ ಪರಿಶೀಲಿಸಿ, ನಂತರ ಮತ್ತೆ ಮಾತನಾಡಿ.",
  "hook.errSend": "ರೆಕಾರ್ಡಿಂಗ್ ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "hook.errPerm": "ಮೈಕ್ ಅನುಮತಿ ಬೇಕು — ಬ್ರೌಸರ್‌ನಲ್ಲಿ microphone ಅನುಮತಿಸಿ.",
  "hook.errNoDevice": "ಯಾವುದೇ microphone ಸಿಗಲಿಲ್ಲ — ಡಿವೈಸ್ ಪರಿಶೀಲಿಸಿ.",
  "hook.errNetwork": "speech ಸೇವೆ ತಲುಪಲಿಲ್ಲ — ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ, ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
  "hook.errNoSpeech": "ಅರ್ಥವಾಗಲಿಲ್ಲ — ಮೈಕ್ ಬಳಿ ಮಾತನಾಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
  "hook.errUnsupported": "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ speech recognition ಇಲ್ಲ — ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
  "hook.errGeneric": "ಅರ್ಥವಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಮಾತನಾಡಿ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
  "hook.errStart": "ಮೈಕ್ ಪ್ರಾರಂಭವಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",

  "rel.now": "ಈಗ",
  "rel.m": "{n}m ಹಿಂದೆ",
  "rel.h": "{n}h ಹಿಂದೆ",
  "rel.d": "{n}d ಹಿಂದೆ",
  "dt.today": "ಇಂದು, {time}",
  "dt.yesterday": "ನಿನ್ನೆ, {time}",
};

const STRINGS: Record<Lang, Record<StringKey, string>> = { en, hi, kn };

/** Translate `key` into `lang`, filling `{placeholders}` from `vars`. */
export function t(lang: Lang, key: StringKey, vars?: Record<string, string | number>): string {
  const template = STRINGS[lang]?.[key] ?? en[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** Short demo phrases — one per parser branch, one scrollable row. */
export const SAMPLE_PHRASES: Record<Lang, string[]> = {
  en: ["Give Ramesh 340 udhaar", "Kavita paid 200", "How much outstanding?", "Meena's balance?"],
  hi: ["Ramesh ko 340 udhaar", "Kavita ne 200 jama", "Aaj kitna udhaar?", "Meena ka baki?"],
  kn: ["ರಮೇಶ್ಗೆ ೩೪೦ ಉಧಾರ", "ಕವಿತಾ ೨೦೦ ಜಮ", "ಇಂದು ಎಷ್ಟು ಉಧಾರ?", "ಸುರೇಶ್ ಬಾಕಿ?"],
};
