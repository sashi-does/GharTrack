import type { Category, DesignCommand, LangCode, ProgressItem, Query, Requirements, RoomRef, RoomType, Side, UpdateItem, WorkType } from './types';

// GharTrack NLU — rule-based, fully offline, multilingual (English, Hindi, Telugu, Tamil, Kannada + code-mixed).
// Pipeline: native digits -> native lexicon -> romanized lexicon -> Indic transliteration fuzzy match -> number words -> intent parsers.

// ---------- Script & language detection ----------
const SCRIPTS = [
  { code: 'hi', name: 'Hindi', from: 0x0900, to: 0x097f },
  { code: 'ta', name: 'Tamil', from: 0x0b80, to: 0x0bff },
  { code: 'te', name: 'Telugu', from: 0x0c00, to: 0x0c7f },
  { code: 'kn', name: 'Kannada', from: 0x0c80, to: 0x0cff },
];

const ROMAN_MARKERS: Record<string, RegExp> = {
  hi: /\b(hai|kya|kitna|kitne|mera|meri|mujhe|chahiye|aur|ho gaya|diya|diye|hazaar|hazar|kharcha|baaki|aaya|aayi|bori|karo|dikhao)\b/,
  te: /\b(naaku|naku|kavali|enta|entha|ayipoyindi|vachindi|icchanu|ichanu|kharchu|migilina|chupinchu|cheyyi|illu|veyyi|vela)\b/,
  ta: /\b(enakku|vendum|evvalavu|mudinjathu|vandhuchu|koduthen|selavu|kaattu)\b/,
  kn: /\b(nanage|beku|eshtu|yeshtu|mugidide|bantu|kotte|kharchu|thorisu)\b/,
};

export interface LanguageDetection { codes: LangCode[]; primary: LangCode; mixed: boolean; label: string }

export function detectLanguages(text: string): LanguageDetection {
  const counts: Record<string, number> = {};
  let latin = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122)) { latin++; continue; }
    for (const s of SCRIPTS) if (cp >= s.from && cp <= s.to) counts[s.code] = (counts[s.code] || 0) + 1;
  }
  const langs = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const lower = text.toLowerCase();
  if (latin > 2) {
    let romanized = null;
    for (const [code, re] of Object.entries(ROMAN_MARKERS)) if (re.test(lower)) { romanized = code; break; }
    if (romanized && !langs.includes(romanized)) langs.push(romanized);
    langs.push('en');
  }
  const unique = [...new Set(langs)] as LangCode[];
  const names: Record<string, string> = { en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', kn: 'Kannada' };
  return {
    codes: unique,
    primary: unique[0] || 'en',
    mixed: unique.length > 1,
    label: unique.map((c) => names[c]).join(' + ') || 'English',
  };
}

// ---------- Native digits ----------
function nativeDigits(text: string): string {
  return text.replace(/[०-९௦-௯౦-౯೦-೯]/g, (ch) => {
    const cp = ch.codePointAt(0)!;
    for (const base of [0x0966, 0x0be6, 0x0c66, 0x0ce6]) if (cp >= base && cp <= base + 9) return String(cp - base);
    return ch;
  });
}

// ---------- Native-script lexicon (substring replacement, longest first) ----------
const NATIVE: Record<string, string> = {
  // Hindi
  'पूजा घर': 'pooja room', 'पूजाघर': 'pooja room', 'मंदिर': 'pooja room', 'पूजा': 'pooja',
  'रसोईघर': 'kitchen', 'रसोई': 'kitchen', 'शयनकक्ष': 'bedroom', 'कमरों': 'rooms', 'कमरे': 'rooms', 'कमरा': 'room',
  'बगीचा': 'garden', 'बगीचे': 'garden', 'स्नानघर': 'bathroom', 'शौचालय': 'toilet', 'सीढ़ियाँ': 'stairs', 'सीढ़ी': 'stairs',
  'मंज़िला': 'floor', 'मंजिला': 'floor', 'मंज़िलें': 'floors', 'मंजिलें': 'floors', 'मंज़िल': 'floor', 'मंजिल': 'floor', 'भूतल': 'ground floor',
  'पहली': 'first', 'पहला': 'first', 'दूसरी': 'second', 'दूसरा': 'second', 'बड़ा': 'bigger', 'बड़ी': 'bigger', 'बड़े': 'bigger',
  'छोटा': 'smaller', 'छोटी': 'smaller', 'और': ' and ', 'जोड़ो': 'add', 'जोड़ें': 'add', 'जोड़': 'add', 'चाहिए': 'want',
  'हटा दो': 'remove', 'हटाओ': 'remove', 'सामने': 'front', 'आगे': 'front', 'पीछे': 'back', 'बाएं': 'left', 'दाएं': 'right',
  'बगल में': 'beside', 'बगल': 'beside', 'के पास': 'beside', 'ईंटें': 'bricks', 'ईंटे': 'bricks', 'ईंट': 'bricks', 'बालू': 'sand', 'रेत': 'sand',
  'सरिया': 'steel', 'बोरियां': 'bags', 'बोरियाँ': 'bags', 'बोरे': 'bags', 'बोरी': 'bags', 'पहुँची': 'arrived', 'पहुंचा': 'arrived',
  'आईं': 'arrived', 'आई': 'arrived', 'आया': 'arrived', 'आए': 'arrived', 'भुगतान किया': 'paid', 'दे दिए': 'paid', 'दिए': 'paid', 'दिया': 'paid',
  'ठेकेदार': 'contractor', 'मिस्त्री': 'mason', 'मज़दूर': 'labour', 'मजदूर': 'labour', 'बिजली वाला': 'electrician',
  'पूरा हो गया': 'completed', 'पूरी हो गई': 'completed', 'हो गया': 'completed', 'हो गई': 'completed', 'ख़त्म': 'completed', 'खत्म': 'completed', 'पूरा': 'completed', 'पूरी': 'completed',
  'शुरू': 'started', 'कितना': 'how much', 'कितने': 'how much', 'कितनी': 'how much', 'खर्चा': 'spent', 'खर्च': 'spent',
  'इस महीने': 'this month', 'पिछले महीने': 'last month', 'बाकी': 'pending', 'बचा': 'pending', 'अधूरा': 'pending', 'काम': 'work',
  'प्रगति': 'progress', 'दिखाओ': 'show', 'दिखाइए': 'show', 'हज़ार': 'thousand', 'हजार': 'thousand', 'लाख': 'lakh', 'करोड़': 'crore',
  'रुपये': 'rupees', 'रुपए': 'rupees', 'रुपया': 'rupees', 'फ़ीट': 'feet', 'फीट': 'feet', 'फुट': 'feet', 'बाय': 'by', 'गुणा': 'by',
  'आज': 'today', 'बजट': 'budget', 'हाँ': 'yes', 'हां': 'yes', 'नहीं': 'no', 'भुगतान': 'payment', 'नींव': 'foundation', 'छत': 'slab',
  'खंभे': 'columns', 'फर्श': 'flooring', 'मेरा': 'my', 'मुझे': 'i', 'मैंने': 'i',
  // Telugu
  'పూజ గది': 'pooja room', 'పూజా గది': 'pooja room', 'దేవుడి గది': 'pooja room', 'వంటగది': 'kitchen', 'వంటిల్లు': 'kitchen',
  'పడక గది': 'bedroom', 'పడకగది': 'bedroom', 'గదులు': 'rooms', 'గది': 'room', 'తోట': 'garden', 'స్నానాల గది': 'bathroom',
  'మెట్లు': 'stairs', 'అంతస్తులు': 'floors', 'అంతస్తు': 'floor', 'మొదటి': 'first', 'రెండవ': 'second', 'రెండో': 'second',
  'కింది': 'ground', 'పెద్దగా': 'bigger', 'పెద్దది': 'bigger', 'పెద్ద': 'bigger', 'చిన్నగా': 'smaller', 'చిన్నది': 'smaller',
  'మరియు': ' and ', 'కావాలి': 'want', 'తీసేయ్': 'remove', 'తీసివేయి': 'remove', 'తొలగించు': 'remove', 'జోడించు': 'add', 'కలుపు': 'add',
  'ముందు': 'front', 'వెనుక': 'back', 'వెనక': 'back', 'పక్కన': 'beside', 'ఇటుకలు': 'bricks', 'ఇటుక': 'bricks', 'ఇసుక': 'sand',
  'ఇనుము': 'steel', 'బస్తాలు': 'bags', 'బస్తా': 'bags', 'వచ్చినాయి': 'arrived', 'వచ్చాయి': 'arrived', 'వచ్చింది': 'arrived',
  'చెల్లించాను': 'paid', 'ఇచ్చాను': 'paid', 'ఇచ్చా': 'paid', 'కట్టాను': 'paid', 'మేస్త్రీ': 'mason', 'మేస్త్రి': 'mason',
  'కూలీలు': 'labour', 'కూలి': 'labour', 'పూర్తి అయింది': 'completed', 'పూర్తయింది': 'completed', 'అయిపోయింది': 'completed', 'పూర్తి': 'completed',
  'మొదలైంది': 'started', 'మొదలుపెట్టారు': 'started', 'ప్రారంభం': 'started', 'ఎంత': 'how much', 'ఖర్చు': 'spent',
  'ఈ నెల': 'this month', 'గత నెల': 'last month', 'పోయిన నెల': 'last month', 'మిగిలిన': 'pending', 'మిగిలి': 'pending',
  'పనులు': 'work', 'పని': 'work', 'చూపించండి': 'show', 'చూపించు': 'show', 'వేలు': 'thousand', 'వేల': 'thousand', 'వెయ్యి': 'thousand',
  'లక్షలు': 'lakh', 'లక్ష': 'lakh', 'కోటి': 'crore', 'రూపాయిలు': 'rupees', 'రూపాయలు': 'rupees', 'అడుగులు': 'feet', 'నిన్న': 'yesterday',
  'ఈరోజు': 'today', 'ఈ రోజు': 'today', 'అవును': 'yes', 'సరే': 'yes', 'వద్దు': 'no', 'కాదు': 'no', 'పునాది': 'foundation',
  'స్తంభాలు': 'columns', 'నాకు': 'i', 'నేను': 'i',
  // Tamil
  'பூஜை அறை': 'pooja room', 'சமையலறை': 'kitchen', 'படுக்கை அறை': 'bedroom', 'படுக்கையறை': 'bedroom', 'அறைகள்': 'rooms', 'அறை': 'room',
  'தோட்டம்': 'garden', 'குளியலறை': 'bathroom', 'கழிவறை': 'toilet', 'படிக்கட்டு': 'stairs', 'மாடி': 'floor', 'தளம்': 'floor',
  'முதல்': 'first', 'இரண்டாவது': 'second', 'தரை': 'ground', 'பெரிதாக': 'bigger', 'பெரிய': 'bigger', 'சிறிதாக': 'smaller', 'சிறிய': 'smaller',
  'மற்றும்': ' and ', 'வேண்டும்': 'want', 'நீக்கு': 'remove', 'சேர்': 'add', 'முன்': 'front', 'பின்': 'back', 'பக்கத்தில்': 'beside',
  'செங்கல்': 'bricks', 'மணல்': 'sand', 'கம்பி': 'steel', 'மூட்டைகள்': 'bags', 'மூட்டை': 'bags', 'வந்தன': 'arrived', 'வந்தது': 'arrived',
  'கொடுத்தேன்': 'paid', 'செலுத்தினேன்': 'paid', 'கொத்தனார்': 'mason', 'கூலி': 'labour', 'முடிந்துவிட்டது': 'completed',
  'முடிந்தது': 'completed', 'முடிஞ்சது': 'completed', 'தொடங்கியது': 'started', 'எவ்வளவு': 'how much', 'செலவு': 'spent',
  'இந்த மாதம்': 'this month', 'கடந்த மாதம்': 'last month', 'மீதமுள்ள': 'pending', 'நிலுவையில்': 'pending', 'வேலை': 'work',
  'காட்டு': 'show', 'ஆயிரம்': 'thousand', 'லட்சம்': 'lakh', 'கோடி': 'crore', 'ரூபாய்': 'rupees', 'அடி': 'feet', 'நேற்று': 'yesterday',
  'இன்று': 'today', 'ஆமாம்': 'yes', 'சரி': 'yes', 'இல்லை': 'no', 'வேண்டாம்': 'no', 'அஸ்திவாரம்': 'foundation', 'எனக்கு': 'i',
  // Kannada
  'ದೇವರ ಕೋಣೆ': 'pooja room', 'ಪೂಜಾ ಕೋಣೆ': 'pooja room', 'ಅಡುಗೆಮನೆ': 'kitchen', 'ಅಡಿಗೆ ಮನೆ': 'kitchen', 'ಮಲಗುವ ಕೋಣೆ': 'bedroom',
  'ಕೋಣೆಗಳು': 'rooms', 'ಕೋಣೆ': 'room', 'ಉದ್ಯಾನ': 'garden', 'ತೋಟ': 'garden', 'ಸ್ನಾನಗೃಹ': 'bathroom', 'ಮೆಟ್ಟಿಲು': 'stairs',
  'ಮಹಡಿ': 'floor', 'ಅಂತಸ್ತು': 'floor', 'ಮೊದಲ': 'first', 'ಎರಡನೇ': 'second', 'ದೊಡ್ಡದು': 'bigger', 'ದೊಡ್ಡ': 'bigger', 'ಸಣ್ಣ': 'smaller',
  'ಮತ್ತು': ' and ', 'ಬೇಕು': 'want', 'ತೆಗೆ': 'remove', 'ಸೇರಿಸು': 'add', 'ಮುಂಭಾಗ': 'front', 'ಮುಂದೆ': 'front', 'ಹಿಂದೆ': 'back',
  'ಪಕ್ಕದಲ್ಲಿ': 'beside', 'ಇಟ್ಟಿಗೆ': 'bricks', 'ಮರಳು': 'sand', 'ಕಬ್ಬಿಣ': 'steel', 'ಚೀಲಗಳು': 'bags', 'ಚೀಲ': 'bags', 'ಬಂದಿದೆ': 'arrived',
  'ಬಂತು': 'arrived', 'ಕೊಟ್ಟೆ': 'paid', 'ಪಾವತಿಸಿದೆ': 'paid', 'ಮೇಸ್ತ್ರಿ': 'mason', 'ಕೂಲಿ': 'labour', 'ಮುಗಿದಿದೆ': 'completed',
  'ಮುಗಿಯಿತು': 'completed', 'ಪೂರ್ಣಗೊಂಡಿದೆ': 'completed', 'ಪ್ರಾರಂಭ': 'started', 'ಎಷ್ಟು': 'how much', 'ಖರ್ಚು': 'spent',
  'ಈ ತಿಂಗಳು': 'this month', 'ಕಳೆದ ತಿಂಗಳು': 'last month', 'ಬಾಕಿ': 'pending', 'ಕೆಲಸ': 'work', 'ತೋರಿಸು': 'show', 'ಸಾವಿರ': 'thousand',
  'ಲಕ್ಷ': 'lakh', 'ಕೋಟಿ': 'crore', 'ರೂಪಾಯಿ': 'rupees', 'ಅಡಿ': 'feet', 'ನಿನ್ನೆ': 'yesterday', 'ಇಂದು': 'today', 'ಹೌದು': 'yes',
  'ಸರಿ': 'yes', 'ಬೇಡ': 'no', 'ಇಲ್ಲ': 'no', 'ಅಡಿಪಾಯ': 'foundation', 'ನನಗೆ': 'i',
};
const NATIVE_KEYS = Object.keys(NATIVE).sort((a, b) => b.length - a.length);

// Whole-word native number words
const NATIVE_NUM: Record<string, number> = {
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'सौ': 100,
  'ఒకటి': 1, 'ఒక': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10, 'ఇరవై': 20, 'ముప్పై': 30, 'నలభై': 40, 'యాభై': 50, 'వంద': 100,
  'ஒன்று': 1, 'இரண்டு': 2, 'மூன்று': 3, 'நான்கு': 4, 'ஐந்து': 5, 'பத்து': 10, 'இருபது': 20, 'முப்பது': 30, 'ஐம்பது': 50, 'நூறு': 100,
  'ಒಂದು': 1, 'ಎರಡು': 2, 'ಮೂರು': 3, 'ನಾಲ್ಕು': 4, 'ಐದು': 5, 'ಹತ್ತು': 10, 'ಇಪ್ಪತ್ತು': 20, 'ಮೂವತ್ತು': 30, 'ಐವತ್ತು': 50, 'ನೂರು': 100,
};

// Romanized / code-mixed vocabulary (word or phrase level)
const ROMAN: [RegExp, string][] = [
  [/\b(ho gaya|ho gayi|ho gaye|poorthi aindi|purthi ayindi|poorthi|purthi|ayipoyindi|aipoyindi|mudinjathu|mudinjiduchu|mugidide|mugiyitu)\b/g, 'completed'],
  [/\b(shuru|modalaindi|start ayindi|aarambam)\b/g, 'started'],
  [/\b(diya|diye|de diya|icchanu|ichanu|ichcha|kattanu|koduthen|kotte|chellinchanu)\b/g, 'paid'],
  [/\b(aaya|aayi|aaye|aa gaya|aa gayi|vachindi|vachayi|vachai|vandhuchu|vanthathu|bantu|bandide)\b/g, 'arrived'],
  [/\b(boriyan|boriya|bori|bastalu|basta|moottai|cheela|cheelagalu)\b/g, 'bags'],
  [/\b(eenten|eent|itukalu|ituka|sengal|ittige)\b/g, 'bricks'],
  [/\b(reti|ret|isuka|manal|maralu|balu)\b/g, 'sand'],
  [/\b(sariya|saria|kambi)\b/g, 'steel'],
  [/\b(thekedar|thekedaar|thekedaar ko|thekedar ko)\b/g, 'contractor'],
  [/\b(mistri|mestri|maistry|mesthri|kothanar)\b/g, 'mason'],
  [/\b(mazdoor|majdoor|kooli|coolie|cooli)\b/g, 'labour'],
  [/\b(rasoi|vantagadi|vanta gadi|samayalarai|adugemane)\b/g, 'kitchen'],
  [/\b(pooja ghar|puja ghar|pooja gadi|puja gadi|devuni gadi|devara kone|poojai arai)\b/g, 'pooja room'],
  [/\b(bagicha|bageecha|thota|thottam)\b/g, 'garden'],
  [/\b(manzil|manjil|anthasthu|antastu|maadi)\b/g, 'floor'],
  [/\b(hazaar|hazar|hajar|hajaar|veyyi|vela|velu|aayiram|saavira|savira)\b/g, 'thousand'],
  [/\b(laakh|lakhs|lac|lacs|lakshalu|laksha|latcham)\b/g, 'lakh'],
  [/\b(kitna|kitne|kitni|enta|entha|evvalavu|evlo|eshtu|yeshtu)\b/g, 'how much'],
  [/\b(kharcha|kharch|karchu|kharchu|selavu)\b/g, 'spent'],
  [/\b(baaki|baki|migilina|migilindi|meedham|baakiyide)\b/g, 'pending'],
  [/\b(dikhao|dikhaiye|chupinchu|choopinchu|kaattu|thorisu)\b/g, 'show'],
  [/\b(is mahine|iss mahine|ee nela|intha maasam|indha maasam|ee tingalu)\b/g, 'this month'],
  [/\b(pichle mahine|pichhle mahine|poyina nela|gatha nela|pona maasam|kaleda tingalu)\b/g, 'last month'],
  [/\b(aur|mariyu|matrum|mattu)\b/g, ' and '],
  [/\b(ninna|nethu|nenu ninna|ninne)\b/g, 'yesterday'],
  [/\b(aaj|eeroju|ee roju|indru|indu)\b/g, 'today'],
  [/\b(rupaye|rupaiye|rupay|rupayalu|roopayi|rubai|rs\.?|inr)\b/g, 'rupees'],
  [/\b(chahiye|kavali|vendum|beku)\b/g, 'want'],
  [/\b(bada|badi|bade|peddaga|pedda|periya|dodda)\b/g, 'bigger'],
  [/\b(chhota|chota|chinnaga|chinna|siriya|sanna)\b/g, 'smaller'],
  [/\b(haan|haa|han|avunu|sare|aamam|aama|howdu|haudu)\b/g, 'yes'],
  [/\b(nahi|nahin|nai|vaddu|kaadu|illa|illai|venda|beda)\b/g, 'no'],
  [/\b(neev|punadi|asthivaram|adipaya)\b/g, 'foundation'],
  [/\b(chhat|chat)\b/g, 'slab'],
];

const ROMAN_NUM: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, bees: 20, pachees: 25, pachchis: 25,
  tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50,
  okati: 1, rendu: 2, moodu: 3, mudu: 3, naalugu: 4, aidu: 5, padi: 10, iravai: 20, muppai: 30, yabhai: 50,
};
const AMBIGUOUS_NUM: Record<string, number> = { ek: 1, do: 2, oka: 1 }; // only numbers when followed by a multiplier
const MULT: Record<string, number> = { hundred: 100, sau: 100, vanda: 100, thousand: 1000, lakh: 100000, crore: 10000000, k: 1000 };

// ---------- Indic transliteration + phonetic skeleton matching (for loanwords: "కిచెన్", "सीमेंट") ----------
const T_VOW: Record<number, string> = { 0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ii', 0x09: 'u', 0x0a: 'uu', 0x0b: 'ru', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au' };
const T_CON: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'ng', 0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'ny',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n', 0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'f', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l',
  0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
};
const T_MAT: Record<number, string> = { 0x3e: 'aa', 0x3f: 'i', 0x40: 'ii', 0x41: 'u', 0x42: 'uu', 0x43: 'ru', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au' };

function scriptBase(cp: number): number | null {
  for (const s of SCRIPTS) if (cp >= s.from && cp <= s.to) return s.from;
  return null;
}

export function transliterate(word: string): string {
  let out = '';
  let pendingA = false;
  let base0: number | null = null;
  for (const ch of word) {
    const cp = ch.codePointAt(0)!;
    const base = scriptBase(cp);
    if (base === null) { if (pendingA) out += 'a'; pendingA = false; out += ch; continue; }
    base0 = base0 ?? base;
    const off = cp - base;
    if (T_CON[off]) { if (pendingA) out += 'a'; out += T_CON[off]; pendingA = true; }
    else if (T_MAT[off]) { out += T_MAT[off]; pendingA = false; }
    else if (off === 0x4d) { pendingA = false; }
    else if (off === 0x3c) { out = out.replace(/ph$/, 'f').replace(/j$/, 'z'); }
    else if (T_VOW[off]) { if (pendingA) out += 'a'; out += T_VOW[off]; pendingA = false; }
    else if (off === 0x02 || off === 0x01) { if (pendingA) out += 'a'; out += 'n'; pendingA = false; }
    else if (off === 0x03) { if (pendingA) out += 'a'; out += 'h'; pendingA = false; }
  }
  // Devanagari schwa deletion at word end; other scripts write explicit virama
  if (pendingA && base0 !== 0x0900) out += 'a';
  return out;
}

export function skeleton(w: string): string {
  let s = w.toLowerCase().replace(/[^a-z]/g, '');
  s = s.replace(/tch/g, 'ch').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/w/g, 'v').replace(/ph/g, 'f').replace(/([tdkgbjc])h/g, '$1').replace(/sh/g, 's').replace(/z/g, 'j');
  const first = s[0] || '';
  let rest = s.slice(1).replace(/[aeiouyh]/g, '');
  rest = rest.replace(/(.)\1+/g, '$1');
  const f = 'aeiou'.includes(first) ? '' : first;
  return (f + rest).replace(/(.)\1+/g, '$1');
}

const LOANWORDS = [
  'kitchen', 'bedroom', 'bedrooms', 'hall', 'living', 'dining', 'pooja', 'balcony', 'garden', 'parking', 'bathroom', 'toilet', 'washroom',
  'master', 'study', 'store', 'utility', 'guest', 'stairs', 'staircase', 'open', 'floor', 'floors', 'ground', 'first', 'second', 'third',
  'plot', 'feet', 'budget', 'cement', 'bags', 'bricks', 'sand', 'steel', 'rods', 'tiles', 'paint', 'pipes', 'wires', 'jelly', 'contractor',
  'mason', 'labour', 'electrician', 'plumber', 'carpenter', 'painter', 'engineer', 'supplier', 'payment', 'advance', 'slab', 'column',
  'columns', 'pillars', 'foundation', 'plinth', 'beam', 'plastering', 'flooring', 'wiring', 'plumbing', 'painting', 'completed', 'complete',
  'finished', 'started', 'pending', 'month', 'total', 'progress', 'delivered', 'front', 'back', 'left', 'right', 'bigger', 'smaller',
  'remove', 'move', 'beside', 'facing', 'east', 'west', 'north', 'south', 'tractor', 'load', 'loads', 'truck', 'tonne', 'photo', 'room',
  'house', 'lakh', 'thousand', 'add', 'size', 'bhk', 'parking', 'balance', 'remaining', 'spent', 'work', 'show',
];
const SKELETONS = new Map<string, string>();
for (const w of LOANWORDS) { const k = skeleton(w); if (k.length >= 2 && !SKELETONS.has(k)) SKELETONS.set(k, w); }
// extra aliases for common recognizer spellings
[['fst', 'first'], ['kmplt', 'completed'], ['flr', 'floor'], ['rm', 'room'], ['bdrm', 'bedroom'], ['bkl', 'balcony'], ['pj', 'pooja'],
 ['blkn', 'balcony'], ['grdn', 'garden'], ['gdn', 'garden'], ['smnt', 'cement'], ['bg', 'bags'], ['bgs', 'bags']].forEach(([k, v]) => SKELETONS.set(k, v));

function fuzzIndicToken(tok: string): string {
  if (!/[ऀ-೿]/.test(tok)) return tok;
  const lat = transliterate(tok);
  const sk = skeleton(lat);
  if (SKELETONS.has(sk)) return SKELETONS.get(sk)!;
  // try dropping a trailing plural/case suffix (e.g. "బ్యాగులు" -> bags)
  for (let cut = 1; cut <= 2 && sk.length - cut >= 2; cut++) {
    const s2 = sk.slice(0, sk.length - cut);
    if (SKELETONS.has(s2) && s2.length >= 3) return SKELETONS.get(s2)!;
  }
  return tok;
}

// ---------- Number normalisation ----------
function numberWordsToDigits(text: string): string {
  const toks = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let total = 0, cur = 0, active = false;
  const flush = () => { if (active) out.push(String(total + cur)); total = 0; cur = 0; active = false; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const next = toks[i + 1];
    const isNum = /^\d+(\.\d+)?$/.test(t);
    if (isNum) {
      const v = parseFloat(t);
      const compound = active && cur % 100 >= 20 && cur % 10 === 0 && v < 10 && Number.isInteger(v); // "20 5" -> 25
      if (active && cur !== 0 && !compound) flush();
      cur += v; active = true; continue;
    }
    if (t in ROMAN_NUM) {
      const v = ROMAN_NUM[t];
      if (active && cur !== 0 && !(cur % 100 >= 20 && v < 10) && !(cur % 100 === 0 && cur >= 100)) flush();
      cur += v; active = true; continue;
    }
    if (t in AMBIGUOUS_NUM && next && next in MULT) { cur += AMBIGUOUS_NUM[t]; active = true; continue; }
    if (t in MULT && active) {
      const m = MULT[t];
      if (m === 100) cur = (cur || 1) * 100;
      else { total += (cur || 1) * m; cur = 0; }
      continue;
    }
    if (t === 'and' && active && next && (next in ROMAN_NUM || /^\d/.test(next)) && total > 0) continue;
    flush();
    out.push(t);
  }
  flush();
  return out.join(' ');
}

// ---------- Full normalisation ----------
export function normalize(raw: string): string {
  let t = ' ' + nativeDigits(String(raw || '')) + ' ';
  for (const k of NATIVE_KEYS) if (t.includes(k)) t = t.split(k).join(' ' + NATIVE[k] + ' ');
  // native whole-word number words
  t = t.split(/\s+/).map((w) => (w in NATIVE_NUM ? String(NATIVE_NUM[w]) : w)).join(' ');
  // fuzzy loanword match for remaining Indic tokens
  t = t.split(/\s+/).map(fuzzIndicToken).join(' ');
  t = t.toLowerCase();
  t = t.replace(/₹\s*/g, ' rupees ').replace(/(\d),(?=\d)/g, '$1').replace(/(\d)\s*k\b/g, '$1 thousand')
    .replace(/(\d)(lakh|lakhs|thousand|bags|ft|feet|sq)/g, '$1 $2').replace(/\bsq\.?\s*ft\b/g, ' sqft ')
    .replace(/\b(\d+)\s*(st|nd|rd|th)\b/g, '$1$2');
  for (const [re, rep] of ROMAN) t = t.replace(re, ' ' + rep + ' ');
  t = t.replace(/\blakhs\b/g, 'lakh').replace(/\bthousands\b/g, 'thousand');
  // keep decimals, separate punctuation into clause marks
  t = t.replace(/(\d)\.(\d)/g, '$1DOT$2').replace(/[.,;!?।]+/g, ' , ').replace(/DOT/g, '.');
  t = t.replace(/[^\w\s.,+×x\-₹/]/g, ' ');
  t = t.replace(/([a-z])-(?=[a-z])/g, '$1 ');
  t = numberWordsToDigits(t.replace(/\s+/g, ' ').trim());
  return t.replace(/\s+/g, ' ').trim();
}

export function extractNumbers(text: string): number[] {
  const n = normalize(text);
  return (n.match(/\d+(\.\d+)?/g) || []).map(Number);
}

// ---------- Yes / No ----------
export function parseYesNo(raw: string): 'yes' | 'no' | null {
  const t = normalize(raw);
  if (/\b(no|cancel|wrong|galat|thappu|tappu|thavaru|change|edit|nope)\b/.test(t)) return 'no';
  if (/\b(yes|yeah|yep|ok|okay|sure|correct|right|confirm|save|go ahead|haan|ji|done|theek|thik|generate|proceed)\b/.test(t)) return 'yes';
  return null;
}

// ---------- Design requirements ----------
const ORD: Record<string, number> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, ground: 0, top: -1 };

export function parseDesign(raw: string): Requirements {
  const t = normalize(raw);
  const r: Requirements = {};
  let m: RegExpMatchArray | null;
  if ((m = t.match(/(\d+)\s*-?\s*(bhk|bed\s*rooms?|bedrooms?|rooms? bed|bed room)/))) r.bedrooms = +m[1];
  else if ((m = t.match(/(\d+)\s*-?\s*(rooms?)\b/)) && !/bath|pooja|store/.test(t.slice(m.index!, m.index! + 20))) r.bedrooms = +m[1];
  if ((m = t.match(/(\d+)\s*(bath\s*rooms?|bathrooms?|toilets?|washrooms?)/))) r.bathrooms = +m[1];

  // plot
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)?\s*(?:by|x|×|into|cross|\*|bai)\s*(\d+(?:\.\d+)?)/))) {
    r.plot = { w: +m[1], d: +m[2] };
  } else if ((m = t.match(/(\d+)\s*(?:sqft|square feet|square foot|sq yards|square yards|gajam|gaj|sq yd)/))) {
    let area = +m[1];
    if (/yard|gaj/.test(m[0])) area *= 9;
    const w = Math.round(Math.sqrt(area * 0.75));
    r.plot = { w, d: Math.round(area / w) };
  }
  if (r.plot && (r.plot.w < 12 || r.plot.d < 15 || r.plot.w > 200 || r.plot.d > 200)) delete r.plot;
  if (r.plot && r.plot.w > r.plot.d) r.plot = { w: r.plot.w, d: r.plot.d }; // width = road frontage as spoken

  // floors
  if ((m = t.match(/\bg\s*\+\s*(\d)/))) r.floors = +m[1] + 1;
  else if ((m = t.match(/ground\s*(?:floor)?\s*(?:plus|\+|and)\s*(\d+|one|two)/))) r.floors = (+m[1] || 1) + 1;
  else if ((m = t.match(/(\d)\s*(?:floors?|storey|story|stories|storeys|floor building)/))) r.floors = +m[1];
  else if (/\b(duplex|double stor(e)?y|two stor(e)?y)\b/.test(t)) r.floors = 2;
  else if (/\b(single (floor|stor(e)?y)|ground (floor )?only|only ground|independent house|one floor)\b/.test(t)) r.floors = 1;
  if (r.floors && (r.floors < 1 || r.floors > 4)) delete r.floors;

  // budget
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*(lakh|crore)/))) {
    const v = +m[1] * (m[2] === 'crore' ? 1e7 : 1e5);
    if (/budget|cost|spend|within|under|rupees|lakh|crore/.test(t)) r.budget = v;
  } else if ((m = t.match(/budget\D{0,20}(\d{5,})/))) r.budget = +m[1];
  else if ((m = t.match(/(\d{6,})\s*rupees/))) r.budget = +m[1];

  const has = (re: RegExp) => re.test(t);
  r.features = {};
  const f = r.features;
  if (has(/\bkitchen\b/)) f.kitchen = true;
  if (has(/\bopen\s*(plan\s*)?kitchen\b|kitchen\s*open\b|\bopen\b.*\bkitchen\b/)) f.openKitchen = true;
  if (has(/\b(pooja|puja|prayer|mandir|temple)\b/)) f.pooja = true;
  if (has(/\b(balcony|balconies|sit ?out|verandah?)\b/)) f.balcony = true;
  if (has(/\b(garden|lawn|greenery|plants)\b/)) f.garden = true;
  if (has(/\b(parking|car|garage|bike)\b/)) f.parking = true;
  if (has(/\b(study|office|work from home)\b/)) f.study = true;
  if (has(/\b(store ?room|storage)\b/)) f.store = true;
  if (has(/\b(utility|wash area)\b/)) f.utility = true;
  if (has(/\b(dining)\b/)) f.dining = true;
  if (has(/\bguest\b/)) f.guest = true;
  if ((m = t.match(/balcony\s*(?:\w+\s*){0,3}?(facing|towards|overlooking|in|at|on)\s*(?:the\s*)?(garden|front|back|rear|road|left|right|east|west|north|south)/))) {
    r.balconySide = sideWord(m[2]);
  } else if ((m = t.match(/(front|back|rear)\s*balcony/))) r.balconySide = sideWord(m[1]);
  if ((m = t.match(/\b(east|west|north|south)\s*(facing|face)\b|\bfacing\s*(east|west|north|south)\b/))) r.facing = m[1] || m[3];
  if (!Object.keys(f).length) delete r.features;
  return r;
}

function sideWord(w: string): Side {
  return ({ garden: 'front', front: 'front', road: 'front', back: 'back', rear: 'back', left: 'left', right: 'right' } as Record<string, Side>)[w] || 'front';
}

// ---------- Design modification commands ----------
export function parseDesignCommand(raw: string): DesignCommand | null {
  const t = normalize(raw);
  let m: RegExpMatchArray | null;
  const target = findRoomRef(t);
  if (/\b(add|need|want|include|put|create|one more|another|extra)\b/.test(t) && /\b(floor|storey)\b/.test(t) && !target) return { action: 'addFloor' };
  if ((m = t.match(/\bg\s*\+\s*(\d)/))) return { action: 'setFloors', floors: +m[1] + 1 };
  if (/\b(remove|delete|drop|no need|don t want|dont want)\b/.test(t) && /\b(top floor|first floor|floor)\b/.test(t) && !target) return { action: 'removeFloor' };
  if ((m = t.match(/\b(add|need|want|include|put|create|one more|another|extra|give)\b/))) {
    const after = t.slice(m.index! + m[0].length);
    const what = findRoomRef(after, true);
    if (what) {
      const besideM = after.match(/\b(beside|next to|near|attached to|attached with|adjacent to|close to|with|for|in)\b(.*)$/);
      const ref = besideM ? findRoomRef(besideM[2]) : null;
      const onFloor = (after.match(/\b(ground|first|second|third|1st|2nd|3rd)\s*floor/) || [])[1];
      return { action: 'add', type: what.type, ref: ref && ref.text !== what.text ? ref : null, floor: onFloor != null ? ORD[onFloor] : null, attached: /attached/.test(after) };
    }
  }
  if (/\b(remove|delete|drop|no need|don t want|dont want|cancel)\b/.test(t) && target) return { action: 'remove', ref: target };
  if (/\b(bigger|larger|increase|expand|enlarge|more space|wider|big)\b/.test(t) && target) {
    const pct = (t.match(/(\d+)\s*(%|percent)/) || [])[1];
    return { action: "resize", ref: target, factor: pct ? 1 + Number(pct) / 100 : 1.35 };
  }
  if (/\b(smaller|reduce|decrease|shrink|less space|compact|small)\b/.test(t) && target) {
    const pct = (t.match(/(\d+)\s*(%|percent)/) || [])[1];
    return { action: "resize", ref: target, factor: pct ? 1 - Number(pct) / 100 : 0.75 };
  }
  if ((m = t.match(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet)?\s*(?:by|x|into)\s*(\d+(?:\.\d+)?)/)) && target) {
    return { action: 'setSize', ref: target, w: +m[1], d: +m[2] };
  }
  if (/\b(move|shift|put|place|bring|change)\b/.test(t) && target) {
    if ((m = t.match(/\b(ground|first|second|third|1st|2nd|3rd|top)\s*floor/))) return { action: 'moveFloor', ref: target, floor: ORD[m[1]] };
    if ((m = t.match(/\b(front|back|rear|left|right|garden|road)\b/))) return { action: 'move', ref: target, side: sideWord(m[1]) };
  }
  if ((m = t.match(/\b(east|west|north|south)\s*facing\b|\bfacing\s*(east|west|north|south)\b/))) return { action: 'facing', facing: m[1] || m[2] };
  if (/\b(undo|go back|revert)\b/.test(t)) return { action: 'undo' };
  return null;
}

const ROOM_WORDS: [RoomType | 'master', RegExp][] = [
  ['master', /\bmaster\s*(bed\s*room|bedroom|room)?\b/],
  ['bath', /\b(attached\s*)?(bath\s*room|bathroom|toilet|washroom|restroom|wc|bath)\b/],
  ['bedroom', /\b(kids?|children|guest|parents?|second|third|fourth|another|\d)?\s*(bed\s*room|bedroom|room for (kids|parents|guests))\b/],
  ['kitchen', /\bkitchen\b/],
  ['living', /\b(living\s*(room)?|hall|drawing\s*room|lounge|family\s*area)\b/],
  ['dining', /\bdining\b/],
  ['pooja', /\b(pooja|puja|prayer|mandir|temple)\s*(room)?\b/],
  ['balcony', /\b(balcony|sit ?out|verandah?)\b/],
  ['study', /\b(study|office)\s*(room)?\b/],
  ['store', /\bstore\s*(room)?\b|\bstorage\b/],
  ['utility', /\butility\b|\bwash area\b/],
  ['stairs', /\bstair(s|case)?\b/],
  ['garden', /\b(garden|lawn)\b/],
  ['parking', /\b(parking|car park|garage)\b/],
];

export function findRoomRef(t: string, forAdd = false): RoomRef | null {
  let best: RoomRef | null = null;
  for (const [type, re] of ROOM_WORDS) {
    const m = t.match(re);
    if (m && (best === null || m.index! < best.index || (m.index! === best.index && m[0].length > best.text.length))) {
      best = { type, index: m.index!, end: m.index! + m[0].length, text: m[0].trim() };
    }
  }
  if (!best) return null;
  if (best.type === 'bedroom') {
    const after = t.slice(best.end).match(/^\s*(?:no\.?|number)?\s*(\d)\b/);
    const n = (best.text.match(/\b(\d|second|third|fourth)\b/) || [])[1] || (after && after[1]);
    const map: Record<string, number> = { second: 2, third: 3, fourth: 4 };
    if (n && !forAdd) best.number = map[n] || +n;
    if (/kid|child/.test(best.text)) best.label = 'Kids Bedroom';
    if (/guest/.test(best.text)) best.label = 'Guest Bedroom';
    if (/parent/.test(best.text)) best.label = 'Parents Bedroom';
  }
  return best;
}

// ---------- Construction updates ----------
const MATERIALS: [string, RegExp, string][] = [
  ['Cement', /\bcement\b/, 'bags'],
  ['Steel (TMT)', /\b(steel|rods?|tmt|iron|saria)\b/, 'tonnes'],
  ['Sand', /\b(sand|m ?sand|river sand)\b/, 'loads'],
  ['Bricks', /\b(bricks?|blocks?)\b/, 'nos'],
  ['Aggregate', /\b(aggregate|jelly|gitti|metal|stones?)\b/, 'loads'],
  ['Tiles', /\b(tiles?|granite|marble)\b/, 'sq ft'],
  ['Paint', /\b(paint|primer|putty)\b/, 'litres'],
  ['Pipes', /\b(pipes?|pvc|cpvc)\b/, 'nos'],
  ['Electrical wire', /\b(wires?|cables?)\b/, 'coils'],
  ['Wood', /\b(wood|timber|doors?|windows?)\b/, 'nos'],
  ['Water tank', /\b(water tank|sintex|tank)\b/, 'nos'],
];
const UNITS: [string, RegExp][] = [
  ['bags', /\b(bags?|sacks?)\b/], ['tonnes', /\b(tons?|tonnes?|tonne)\b/], ['kg', /\b(kg|kgs|kilos?)\b/], ['loads', /\b(loads?|tractors?|trucks?|lorry|lorries|tippers?)\b/],
  ['nos', /\b(nos|pieces?|numbers?|units?)\b/], ['sq ft', /\b(sq ?ft|sqft|square feet)\b/], ['litres', /\b(litres?|liters?|ltrs?)\b/], ['coils', /\bcoils?\b/],
];
const PAYEES: [string, RegExp, Category][] = [
  ['Contractor', /\b(contractor|builder)\b/, 'Labour'], ['Mason', /\b(mason|mestri)\b/, 'Labour'], ['Labour', /\b(labour|labor|workers?|helpers?)\b/, 'Labour'],
  ['Electrician', /\belectrician\b/, 'Labour'], ['Plumber', /\bplumber\b/, 'Labour'], ['Carpenter', /\bcarpenter\b/, 'Labour'], ['Painter', /\bpainter\b/, 'Labour'],
  ['Engineer', /\b(engineer|architect|designer)\b/, 'Professional & approvals'], ['Municipality', /\b(municipality|permit|approval|panchayat|corporation|registration)\b/, 'Professional & approvals'],
  ['Supplier', /\b(supplier|shop|dealer|hardware|vendor)\b/, 'Materials'],
];
const WORK: [WorkType, RegExp][] = [
  ['slab', /\b(slab|roof|ceiling|lintel|chhat)\b/], ['columns', /\b(columns?|pillars?)\b/], ['foundation', /\b(foundation|footings?|excavation|digging)\b/],
  ['plinth', /\bplinth\b/], ['walls', /\b(brick ?work|walls?|masonry)\b/], ['electrical', /\b(electrical|wiring|conduits?)\b/], ['plumbing', /\bplumbing\b/],
  ['plaster', /\b(plaster(ing)?)\b/], ['flooring', /\b(flooring|floor tiles|tiling)\b/], ['doors', /\b(doors?|windows?|frames?)\b/], ['painting', /\b(painting)\b/],
  ['site', /\b(bhoomi pooja|bhumi puja|site clearing|clearing|marking)\b/], ['finishing', /\b(finishing|handover)\b/],
];

function clauses(t: string): string[] {
  return t.split(/\s*(?:,|\band then\b|\bthen\b|\balso\b|\band\b)\s*/).map((s) => s.trim()).filter(Boolean);
}

function amountIn(c: string): number | null {
  let m: RegExpMatchArray | null;
  if ((m = c.match(/(\d+(?:\.\d+)?)\s*(lakh|crore|thousand)/))) return +m[1] * (m[2] === 'lakh' ? 1e5 : m[2] === 'crore' ? 1e7 : 1e3);
  if ((m = c.match(/rupees\s*(\d+(?:\.\d+)?)/) || c.match(/(\d+(?:\.\d+)?)\s*rupees/))) return +m[1];
  return null;
}

function floorIn(c: string): number | null {
  const m = c.match(/\b(ground|first|second|third|1st|2nd|3rd|top)\s*-?\s*floor/);
  return m ? ORD[m[1]] : null;
}

export function parseUpdate(raw: string): { items: UpdateItem[]; date: number | null; normalized: string } {
  const t = normalize(raw);
  const items: UpdateItem[] = [];
  let date: number | null = null;
  if (/\byesterday\b|\bkal\b/.test(t)) date = -1;
  const parts = clauses(t);
  // merge numeric-only fragments back (e.g. "paid contractor , 25000 rupees")
  for (let i = 0; i < parts.length; i++) {
    const c = parts[i];
    const isPay = /\b(paid|pay|payment|advance|gave|given|transferred|sent|spent)\b/.test(c);
    const mat = MATERIALS.find(([, re]) => re.test(c));
    const work = WORK.find(([, re]) => re.test(c));
    const status: ProgressItem['status'] | null = /\b(completed|complete|done|finished|over|ready|casted|cast)\b/.test(c) ? 'done'
      : /\b(started|start|starting|began|begun|in progress|ongoing|going on|working on)\b/.test(c) ? 'in_progress' : null;
    let amount = amountIn(c);
    if (isPay) {
      const payee = PAYEES.find(([, re]) => re.test(c));
      const forMat = MATERIALS.find(([, re]) => re.test(c));
      if (amount == null) {
        const n = c.match(/(\d{3,}(?:\.\d+)?)/);
        if (n) amount = +n[1];
      }
      items.push({
        kind: 'payment', amount, unclear: amount == null ? ['amount'] : [],
        payee: payee ? payee[0] : forMat ? 'Supplier' : 'Other',
        category: payee ? payee[2] : forMat ? 'Materials' : 'Other',
        note: forMat ? `For ${forMat[0].toLowerCase()}` : '',
      });
      continue;
    }
    if (mat && /\b(arrived|delivered|came|received|got|bought|purchased|ordered|unloaded|dropped)\b|\d/.test(c) && !status) {
      const unit = UNITS.find(([, re]) => re.test(c));
      const qm = c.match(/(\d+(?:\.\d+)?)(?!\s*(rupees|lakh|thousand))/);
      let qty = qm ? +qm[1] : null;
      if (amount != null && qty === amount) qty = null;
      items.push({ kind: 'material', material: mat[0], qty, unit: unit ? unit[0] : mat[2], cost: amount, unclear: qty == null ? ['qty'] : [] });
      continue;
    }
    if (work && (status || /\b(slab|foundation|plinth)\b/.test(c))) {
      const pct = (c.match(/(\d+)\s*(%|percent)/) || [])[1];
      items.push({ kind: 'progress', work: work[0], floor: floorIn(c), status: status || (pct ? 'in_progress' : 'done'), percent: pct ? +pct : null, text: c });
      continue;
    }
    const last = items[items.length - 1];
    if (amount != null && last && last.kind === 'payment' && last.amount == null) {
      last.amount = amount; last.unclear = []; continue;
    }
    if (c.split(' ').length > 2) items.push({ kind: 'note', text: c });
  }
  return { items, date, normalized: t };
}

// ---------- Queries ----------
export function isQuery(raw: string): boolean {
  const t = normalize(raw);
  if (/[?？]/.test(raw)) return true;
  if (/^(how|what|which|when|where|show|tell|list|give me|is|are|did|do i|have i|kya|how much)\b/.test(t)) return true;
  if (/\b(how much|how many|what)\b/.test(t)) return true;
  if (/\b(paid|arrived|delivered|completed|done|finished|started|received|came)\b/.test(t)) return false;
  return /\b(show|pending|remaining|unfinished|progress|status|summary|spent|balance|budget left)\b/.test(t);
}

export function parseQuery(raw: string): Query {
  const t = normalize(raw);
  const q: Query = { type: null, range: 'all', category: null, payee: null, material: null };
  if (/\bthis month\b|\bcurrent month\b/.test(t)) q.range = 'month';
  else if (/\blast month\b|\bprevious month\b/.test(t)) q.range = 'lastMonth';
  else if (/\bthis week\b|\blast 7 days\b/.test(t)) q.range = 'week';
  else if (/\btoday\b/.test(t)) q.range = 'today';
  const mat = MATERIALS.find(([, re]) => re.test(t));
  const payee = PAYEES.find(([, re]) => re.test(t));
  if (/\b(budget|balance|remaining money|money left|left in budget|how much left)\b/.test(t)) q.type = 'budget';
  else if (/\bhow many\b/.test(t) && mat) { q.type = 'material'; q.material = mat[0]; }
  else if (/\b(spent|spend|cost|expense|expenses|paid|payment|payments|money|kharcha)\b/.test(t) || (/\bhow much\b/.test(t) && !/\bwork\b/.test(t))) {
    q.type = 'spend';
    if (payee) q.payee = payee[0];
    if (/\blabou?r\b/.test(t)) q.category = 'Labour';
    else if (mat) q.category = 'Materials';
  } else if (/\b(pending|remaining|unfinished|left|incomplete|to do|todo|not done|what work|next)\b/.test(t)) q.type = 'pending';
  else if (/\b(material|materials|stock|delivered|deliveries)\b/.test(t) || mat) { q.type = 'material'; q.material = mat ? mat[0] : null; }
  else if (/\b(photo|photos|pictures|images)\b/.test(t)) q.type = 'photos';
  else if (/\b(progress|status|how far|percent|complete|summary|my house|update)\b/.test(t)) q.type = 'progress';
  return q;
}

// Parse a single spoken amount ("25 thousand", "₹25,000", "pachees hazaar", "2.5 lakh") or quantity.
export function parseAmount(raw: string): number | null {
  const t = normalize(raw);
  const a = amountIn(t);
  if (a != null) return a;
  const m = t.match(/(\d+(?:\.\d+)?)/);
  return m ? +m[1] : null;
}

// Amounts that differ between recognition alternatives -> ambiguity to ask about.
export function amountCandidates(transcripts: string[]): number[] {
  const set = new Set<number>();
  for (const tr of transcripts) for (const it of parseUpdate(tr).items) if (it.kind === 'payment' && it.amount) set.add(it.amount);
  return [...set];
}
