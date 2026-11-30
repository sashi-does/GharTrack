import type { LangCode, QueryRange } from './types';

type Phrase = string | ((...a: any[]) => string);
// Spoken + on-screen assistant phrases. Room/material names stay in English (natural code-mixing).
const P: Record<string, any> = {
  welcome: {
    en: 'Namaste! Tell me about the home you dream of. For example: a three bedroom house with an open kitchen, a pooja room and a balcony.',
    hi: 'नमस्ते! अपने सपनों के घर के बारे में बताइए। जैसे: तीन बेडरूम, ओपन किचन, पूजा रूम और बालकनी।',
    te: 'నమస్తే! మీ కలల ఇంటి గురించి చెప్పండి. ఉదాహరణకు: మూడు బెడ్రూమ్‌లు, ఓపెన్ కిచెన్, పూజ గది, బాల్కనీ.',
    ta: 'வணக்கம்! உங்கள் கனவு வீட்டைப் பற்றி சொல்லுங்கள். உதாரணமாக: மூன்று படுக்கையறை, ஓபன் கிச்சன், பூஜை அறை, பால்கனி.',
    kn: 'ನಮಸ್ತೆ! ನಿಮ್ಮ ಕನಸಿನ ಮನೆಯ ಬಗ್ಗೆ ಹೇಳಿ. ಉದಾಹರಣೆಗೆ: ಮೂರು ಬೆಡ್‌ರೂಮ್, ಓಪನ್ ಕಿಚನ್, ಪೂಜಾ ಕೋಣೆ, ಬಾಲ್ಕನಿ.',
  },
  askPlot: {
    en: 'What is your plot size? For example, 30 by 40 feet.',
    hi: 'आपके प्लॉट का साइज़ क्या है? जैसे 30 बाय 40 फ़ीट।',
    te: 'మీ ప్లాట్ సైజ్ ఎంత? ఉదాహరణకు 30 బై 40 అడుగులు.',
    ta: 'உங்கள் மனையின் அளவு என்ன? உதாரணமாக 30 க்கு 40 அடி.',
    kn: 'ನಿಮ್ಮ ನಿವೇಶನದ ಅಳತೆ ಎಷ್ಟು? ಉದಾಹರಣೆಗೆ 30 ಬೈ 40 ಅಡಿ.',
  },
  askBedrooms: {
    en: 'How many bedrooms do you need?',
    hi: 'आपको कितने बेडरूम चाहिए?',
    te: 'మీకు ఎన్ని బెడ్రూమ్‌లు కావాలి?',
    ta: 'உங்களுக்கு எத்தனை படுக்கையறைகள் வேண்டும்?',
    kn: 'ನಿಮಗೆ ಎಷ್ಟು ಬೆಡ್‌ರೂಮ್‌ಗಳು ಬೇಕು?',
  },
  askFloors: {
    en: 'How many floors? Ground only, or ground plus one?',
    hi: 'कितनी मंज़िलें? सिर्फ़ ग्राउंड, या ग्राउंड प्लस वन?',
    te: 'ఎన్ని అంతస్తులు? గ్రౌండ్ మాత్రమేనా, లేక గ్రౌండ్ ప్లస్ వన్?',
    ta: 'எத்தனை மாடிகள்? தரைத்தளம் மட்டுமா, அல்லது ஜி பிளஸ் ஒன்?',
    kn: 'ಎಷ್ಟು ಮಹಡಿಗಳು? ಗ್ರೌಂಡ್ ಮಾತ್ರವೇ, ಅಥವಾ ಜಿ ಪ್ಲಸ್ ಒನ್?',
  },
  askBudget: {
    en: 'What is your approximate budget? For example, 35 lakh.',
    hi: 'आपका अनुमानित बजट कितना है? जैसे 35 लाख।',
    te: 'మీ బడ్జెట్ సుమారు ఎంత? ఉదాహరణకు 35 లక్షలు.',
    ta: 'உங்கள் தோராயமான பட்ஜெட் எவ்வளவு? உதாரணமாக 35 லட்சம்.',
    kn: 'ನಿಮ್ಮ ಅಂದಾಜು ಬಜೆಟ್ ಎಷ್ಟು? ಉದಾಹರಣೆಗೆ 35 ಲಕ್ಷ.',
  },
  confirmDesign: {
    en: (s: string) => `Let me confirm: ${s}. Shall I create the 3D design? Say yes, or tell me what to change.`,
    hi: (s: string) => `मैंने यह समझा: ${s}. क्या मैं 3D डिज़ाइन बनाऊँ? हाँ बोलिए, या बताइए क्या बदलना है।`,
    te: (s: string) => `నేను అర్థం చేసుకున్నది: ${s}. 3D డిజైన్ తయారు చేయనా? అవును అనండి, లేదా ఏమి మార్చాలో చెప్పండి.`,
    ta: (s: string) => `நான் புரிந்துகொண்டது: ${s}. 3D வடிவமைப்பை உருவாக்கட்டுமா? ஆமாம் என்று சொல்லுங்கள், அல்லது என்ன மாற்ற வேண்டும் என்று சொல்லுங்கள்.`,
    kn: (s: string) => `ನಾನು ಅರ್ಥ ಮಾಡಿಕೊಂಡಿದ್ದು: ${s}. 3D ವಿನ್ಯಾಸ ಮಾಡಲೇ? ಹೌದು ಎನ್ನಿ, ಅಥವಾ ಏನು ಬದಲಾಯಿಸಬೇಕು ಹೇಳಿ.`,
  },
  designReady: {
    en: 'Your 3D home concept is ready. Rotate it with your finger. You can say things like: make the kitchen bigger, or move the balcony to the front.',
    hi: 'आपका 3D घर तैयार है। उंगली से घुमाकर देखिए। आप बोल सकते हैं: किचन बड़ा करो, या बालकनी आगे करो।',
    te: 'మీ 3D ఇంటి డిజైన్ సిద్ధం. వేలితో తిప్పి చూడండి. మీరు చెప్పవచ్చు: కిచెన్ పెద్దగా చేయి, లేదా బాల్కనీ ముందుకు జరుపు.',
    ta: 'உங்கள் 3D வீடு தயார். விரலால் சுழற்றிப் பாருங்கள். நீங்கள் சொல்லலாம்: கிச்சனை பெரிதாக்கு, அல்லது பால்கனியை முன்னால் வை.',
    kn: 'ನಿಮ್ಮ 3D ಮನೆ ಸಿದ್ಧವಾಗಿದೆ. ಬೆರಳಿನಿಂದ ತಿರುಗಿಸಿ ನೋಡಿ. ನೀವು ಹೇಳಬಹುದು: ಕಿಚನ್ ದೊಡ್ಡದು ಮಾಡು, ಅಥವಾ ಬಾಲ್ಕನಿ ಮುಂದೆ ಇಡು.',
  },
  readBack: {
    en: (s: string) => `I heard: ${s}. Shall I save this?`,
    hi: (s: string) => `मैंने सुना: ${s}. क्या मैं इसे सेव करूँ?`,
    te: (s: string) => `నేను విన్నది: ${s}. దీన్ని సేవ్ చేయనా?`,
    ta: (s: string) => `நான் கேட்டது: ${s}. இதைச் சேமிக்கட்டுமா?`,
    kn: (s: string) => `ನಾನು ಕೇಳಿದ್ದು: ${s}. ಇದನ್ನು ಸೇವ್ ಮಾಡಲೇ?`,
  },
  saved: { en: 'Saved to your construction record.', hi: 'आपके रिकॉर्ड में सेव हो गया।', te: 'మీ రికార్డ్‌లో సేవ్ అయింది.', ta: 'உங்கள் பதிவில் சேமிக்கப்பட்டது.', kn: 'ನಿಮ್ಮ ದಾಖಲೆಯಲ್ಲಿ ಸೇವ್ ಆಗಿದೆ.' },
  notSaved: { en: 'Okay, nothing was saved. You can correct it and try again.', hi: 'ठीक है, कुछ सेव नहीं हुआ। सुधारकर फिर से कोशिश करें।', te: 'సరే, ఏమీ సేవ్ కాలేదు. సరిచేసి మళ్ళీ ప్రయత్నించండి.', ta: 'சரி, எதுவும் சேமிக்கப்படவில்லை. திருத்தி மீண்டும் முயற்சிக்கவும்.', kn: 'ಸರಿ, ಏನೂ ಸೇವ್ ಆಗಿಲ್ಲ. ಸರಿಪಡಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.' },
  repeatAmount: { en: "I didn't catch the amount. Please say only the amount.", hi: 'मुझे रकम समझ नहीं आई। कृपया सिर्फ़ रकम बोलिए।', te: 'మొత్తం సరిగ్గా వినలేదు. దయచేసి మొత్తం మాత్రమే చెప్పండి.', ta: 'தொகை சரியாக கேட்கவில்லை. தயவுசெய்து தொகையை மட்டும் சொல்லுங்கள்.', kn: 'ಮೊತ್ತ ಸರಿಯಾಗಿ ಕೇಳಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮೊತ್ತವನ್ನು ಮಾತ್ರ ಹೇಳಿ.' },
  repeatQty: { en: "I didn't catch the quantity. Please say only the quantity.", hi: 'मात्रा समझ नहीं आई। कृपया सिर्फ़ मात्रा बोलिए।', te: 'పరిమాణం సరిగ్గా వినలేదు. దయచేసి పరిమాణం మాత్రమే చెప్పండి.', ta: 'அளவு சரியாக கேட்கவில்லை. அளவை மட்டும் சொல்லுங்கள்.', kn: 'ಪ್ರಮಾಣ ಸರಿಯಾಗಿ ಕೇಳಲಿಲ್ಲ. ಪ್ರಮಾಣವನ್ನು ಮಾತ್ರ ಹೇಳಿ.' },
  notUnderstood: { en: "Sorry, I couldn't understand that. Please try again in simple words.", hi: 'माफ़ कीजिए, समझ नहीं आया। आसान शब्दों में फिर बोलिए।', te: 'క్షమించండి, అర్థం కాలేదు. సులభమైన మాటల్లో మళ్ళీ చెప్పండి.', ta: 'மன்னிக்கவும், புரியவில்லை. எளிய வார்த்தைகளில் மீண்டும் சொல்லுங்கள்.', kn: 'ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ಸರಳ ಪದಗಳಲ್ಲಿ ಮತ್ತೆ ಹೇಳಿ.' },
  spent: {
    en: (amt: string, range: string) => `You have spent ${amt} ${range}.`,
    hi: (amt: string, range: string) => `आपने ${range} ${amt} खर्च किए हैं।`,
    te: (amt: string, range: string) => `మీరు ${range} ${amt} ఖర్చు చేశారు.`,
    ta: (amt: string, range: string) => `நீங்கள் ${range} ${amt} செலவு செய்துள்ளீர்கள்.`,
    kn: (amt: string, range: string) => `ನೀವು ${range} ${amt} ಖರ್ಚು ಮಾಡಿದ್ದೀರಿ.`,
  },
  pending: {
    en: (n: number, list: string) => `${n} items are pending. Next up: ${list}.`,
    hi: (n: number, list: string) => `${n} काम बाकी हैं। अगला: ${list}.`,
    te: (n: number, list: string) => `${n} పనులు మిగిలి ఉన్నాయి. తర్వాత: ${list}.`,
    ta: (n: number, list: string) => `${n} வேலைகள் நிலுவையில் உள்ளன. அடுத்தது: ${list}.`,
    kn: (n: number, list: string) => `${n} ಕೆಲಸಗಳು ಬಾಕಿ ಇವೆ. ಮುಂದಿನದು: ${list}.`,
  },
  progress: {
    en: (p: number, last: string) => `Your house is ${p} percent complete. Last completed: ${last}.`,
    hi: (p: number, last: string) => `आपका घर ${p} प्रतिशत पूरा हुआ है। आख़िरी पूरा काम: ${last}.`,
    te: (p: number, last: string) => `మీ ఇల్లు ${p} శాతం పూర్తయింది. చివరగా పూర్తయింది: ${last}.`,
    ta: (p: number, last: string) => `உங்கள் வீடு ${p} சதவீதம் முடிந்துள்ளது. கடைசியாக முடிந்தது: ${last}.`,
    kn: (p: number, last: string) => `ನಿಮ್ಮ ಮನೆ ${p} ಶೇಕಡಾ ಪೂರ್ಣವಾಗಿದೆ. ಕೊನೆಯದಾಗಿ ಮುಗಿದಿದ್ದು: ${last}.`,
  },
  budgetLeft: {
    en: (spent: string, left: string) => `You have spent ${spent}. ${left} is left in your budget.`,
    hi: (spent: string, left: string) => `आपने ${spent} खर्च किए हैं। बजट में ${left} बचे हैं।`,
    te: (spent: string, left: string) => `మీరు ${spent} ఖర్చు చేశారు. బడ్జెట్‌లో ${left} మిగిలి ఉంది.`,
    ta: (spent: string, left: string) => `நீங்கள் ${spent} செலவு செய்துள்ளீர்கள். பட்ஜெட்டில் ${left} மீதம் உள்ளது.`,
    kn: (spent: string, left: string) => `ನೀವು ${spent} ಖರ್ಚು ಮಾಡಿದ್ದೀರಿ. ಬಜೆಟ್‌ನಲ್ಲಿ ${left} ಉಳಿದಿದೆ.`,
  },
  range: {
    month: { en: 'this month', hi: 'इस महीने', te: 'ఈ నెల', ta: 'இந்த மாதம்', kn: 'ಈ ತಿಂಗಳು' },
    lastMonth: { en: 'last month', hi: 'पिछले महीने', te: 'గత నెల', ta: 'கடந்த மாதம்', kn: 'ಕಳೆದ ತಿಂಗಳು' },
    week: { en: 'this week', hi: 'इस हफ़्ते', te: 'ఈ వారం', ta: 'இந்த வாரம்', kn: 'ಈ ವಾರ' },
    today: { en: 'today', hi: 'आज', te: 'ఈరోజు', ta: 'இன்று', kn: 'ಇಂದು' },
    all: { en: 'so far', hi: 'अब तक', te: 'ఇప్పటివరకు', ta: 'இதுவரை', kn: 'ಇಲ್ಲಿಯವರೆಗೆ' },
  },
};

export function t(key: string, lang: LangCode, ...args: (string | number)[]): string {
  const e = P[key];
  if (!e) return key;
  const v: Phrase = e[lang] ?? e.en;
  return typeof v === 'function' ? v(...args) : v;
}
export function rangeText(r: QueryRange, lang: LangCode): string { return (P.range[r] || P.range.all)[lang] || P.range.all.en; }

// Spoken amount in Indian style: "3.25 lakh rupees" / "25,000 rupees"
export function speakAmount(n: number, lang: LangCode = 'en'): string {
  const word = ({ en: 'rupees', hi: 'रुपये', te: 'రూపాయలు', ta: 'ரூபாய்', kn: 'ರೂಪಾಯಿ' } as Record<string, string>)[lang] || 'rupees';
  const lakh = ({ en: 'lakh', hi: 'लाख', te: 'లక్షల', ta: 'லட்சம்', kn: 'ಲಕ್ಷ' } as Record<string, string>)[lang] || 'lakh';
  if (n >= 100000) return `${+(n / 100000).toFixed(2)} ${lakh} ${word}`;
  return `${Math.round(n).toLocaleString('en-IN')} ${word}`;
}
export const inr = (n: number | null | undefined) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const inrShort = (n: number) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} L` : inr(n));

export const UI: Record<LangCode, { tap: string; listening: string; type: string }> = {
  en: { tap: 'Tap & speak', listening: 'Listening…', type: 'Type instead' },
  hi: { tap: 'टैप करें और बोलें', listening: 'सुन रहा हूँ…', type: 'टाइप करें' },
  te: { tap: 'నొక్కి మాట్లాడండి', listening: 'వింటున్నాను…', type: 'టైప్ చేయండి' },
  ta: { tap: 'தட்டி பேசுங்கள்', listening: 'கேட்கிறேன்…', type: 'தட்டச்சு செய்க' },
  kn: { tap: 'ಒತ್ತಿ ಮಾತನಾಡಿ', listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ…', type: 'ಟೈಪ್ ಮಾಡಿ' },
};

export const LANGS: { code: LangCode; label: string; native: string; bcp: string }[] = [
  { code: 'en', label: 'English', native: 'English', bcp: 'en-IN' },
  { code: 'hi', label: 'Hindi', native: 'हिंदी', bcp: 'hi-IN' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', bcp: 'te-IN' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', bcp: 'ta-IN' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', bcp: 'kn-IN' },
];
export const bcp = (code: LangCode) => (LANGS.find((l) => l.code === code) || LANGS[0]).bcp;
