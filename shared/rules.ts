import { NOT_SAID, PART_IDS, type PartId, type Score } from './types.ts';

// The hand-written rules: the words people use when they say each part of a brief, in English,
// Hindi and Bengali. On their own they are rough (see eval/report-engine.txt). The trained
// engine takes what they see as part of its input, and they supply the quote for a part.

export type Cue = { re: RegExp; group: string };

const c = (group: string, source: string): Cue => ({ re: new RegExp(source, 'iu'), group });
// \b does not work around Devanagari or Bengali letters, so non-Latin cues use plain matching.
const W = (words: string) => `(?<![\\p{L}])(?:${words})(?![\\p{L}])`;

export const CUES: Record<PartId, Cue[]> = {
  goal: [
    c('ask', W("i want|i need|i would like|i'd like|please|help me|can you|could you|make|create|build|write|prepare|draft|design|generate|plan|set up|give me")),
    c('ask', 'चाहिए|चाहता|चाहती|बनाओ|बनाना|बना दो|बनाइए|लिखो|लिखना|तैयार कर|मदद'),
    c('ask', 'চাই|বানাও|বানাতে|বানিয়ে|লিখে|লেখো|তৈরি কর|সাহায্য'),
    c('ask', W('chahiye|banao|banana|bana do|likho|likhna|taiyar|madad')),
    c('why', W('so that|because|in order to|the aim|the goal is|the point is|the purpose|so we can|so i can|so they can|so he can|so she can|i am trying to|we are trying to')),
    c('why', 'ताकि|क्योंकि|इसलिए|मकसद|उद्देश्य|লক্ষ্য|যাতে|কারণ|উদ্দেশ্য'),
    c('why', W('taki|kyunki|isliye|maksad')),
  ],
  context: [
    c('who', W("i am a|i'm a|i am an|i'm an|i work|i run|i teach|i study|we are a|my team|my company|my shop|my class|my college|my school|our team|our company")),
    c('who', 'मैं एक|मेरी टीम|मेरी कंपनी|मेरी दुकान|हमारी|आমি একজন|আমার দল|আমার দোকান|আমাদের'),
    c('who', W('main ek|meri team|meri company|meri dukaan|hamari')),
    c('situation', W('last month|last week|last year|this month|this week|this quarter|right now|currently|recently|yesterday|the situation|background|what happened|the problem is|we lost|we grew|we sold|we have|i have|there are|there is')),
    c('situation', 'पिछले|इस महीने|इस हफ्ते|अभी|समस्या|हमारे पास|मेरे पास|গত|এই মাসে|এই সপ্তাহে|এখন|সমস্যা|আমাদের কাছে|আমার কাছে'),
    c('situation', W('pichle|is mahine|abhi|samasya|hamare paas|mere paas')),
    c('material', W('the data|the numbers|the figures|the notes|the file|the sheet|attached|here is|here are|use these|the points are|the facts')),
    c('material', 'आंकड़े|डेटा|नोट्स|फ़ाइल|ডেটা|তথ্য|নোট|ফাইল|সংখ্যা'),
  ],
  reader: [
    c('named', W('for my (?:manager|boss|teacher|professor|client|customer|customers|team|class|parents|students|investors|friend|friends|landlord|colleague|colleagues|director|principal|users)|for (?:the|our) (?:manager|boss|teacher|client|customers|team|class|students|investors|users|board|committee|panel)|audience is|the audience|the reader|readers are|it is for|this is for|who will read|will be read by|to my (?:manager|boss|teacher|professor|client|landlord|team)')),
    c('named', 'मैनेजर के लिए|बॉस के लिए|टीचर के लिए|ग्राहक|ग्राहकों|छात्रों के लिए|टीम के लिए|पढ़ने वाले|के लिए है|ম্যানেজারের জন্য|বসের জন্য|শিক্ষকের জন্য|গ্রাহক|ছাত্রদের জন্য|দলের জন্য|পাঠক'),
    c('named', W('manager ke liye|boss ke liye|teacher ke liye|customers ke liye|team ke liye')),
    c('about', W("care about|cares about|only cares|who knows|doesn't know|don't know|do not know|does not know|new to|beginner|beginners|expert|experts|is busy|are busy|has no time|wants to see|want to see|already know|already knows|not technical|non technical|non-technical")),
    c('about', 'नहीं जानते|व्यस्त|नए हैं|देखना चाहते|জানেন না|ব্যস্ত|নতুন|দেখতে চান'),
    c('loose', W('for work|for office|for school|for college|for people')),
  ],
  output: [
    c('form', W('presentation|slides?|deck|ppt|email|mail|letter|message|table|sheet|spreadsheet|report|chart|graph|screen|app|page|website|list|plan|summary|note|post|essay|script|timetable|schedule|poster|form|dashboard')),
    c('form', 'प्रेजेंटेशन|स्लाइड|ईमेल|चिट्ठी|तालिका|टेबल|शीट|रिपोर्ट|चार्ट|सूची|योजना|सारांश|প্রেজেন্টেশন|স্লাইড|ইমেল|চিঠি|টেবিল|শিট|রিপোর্ট|চার্ট|তালিকা|পরিকল্পনা|সারাংশ'),
    c('length', W('(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -](?:slides?|words?|pages?|rows?|minutes?|lines?|paragraphs?|points?|bullets?|screens?|columns?|sections?|steps?|sentences?)|one page|half a page|short|brief|under \\d+|no more than \\d+|at most \\d+')),
    c('length', '(?:\\d+|एक|दो|तीन|चार|पांच|पाँच|छह|सात) (?:स्लाइड|शब्द|पेज|पन्ने|लाइन|बिंदु|मिनट)|छोटा|(?:\\d+|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত)(?:টি|টা)? (?:স্লাইড|শব্দ|পাতা|লাইন|পয়েন্ট|মিনিট)|ছোট'),
    c('shape', W('sections?|headings?|columns?|first slide|last slide|one slide|title|bullets?|bullet points|pdf|excel|word file|csv|google sheet|google doc|subject line|with a chart|with a table|start with|end with|then a')),
    c('shape', 'शीर्षक|कॉलम|खंड|पहली स्लाइड|आखिरी स्लाइड|শিরোনাম|কলাম|প্রথম স্লাইড|শেষ স্লাইড|অংশ'),
  ],
  limits: [
    c('must', W('must|has to|have to|make sure|be sure to|always include|need to include')),
    c('not', W("must not|should not|shouldn't|do not|don't|no jargon|avoid|without|leave out|never|not more than|no more than|at most|only")),
    c('time', W('by (?:\\d|today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|noon|evening|morning|the end)|deadline|due|before \\d|in \\d+ (?:minutes?|hours?|days?)')),
    c('tone', W('tone|formal|informal|friendly|polite|warm|firm|professional|simple words|simple language|plain english|plain language|respectful|casual')),
    c('means', W('budget|under (?:rs|rupees|\\$|₹)|within (?:rs|rupees|\\$|₹)|free tools?|use (?:excel|google|python|canva|powerpoint|word)|on my phone')),
    c('loose', W('keep it simple|keep it short|nothing fancy|not too long')),
    c('must', 'ज़रूर|जरूर|होना चाहिए|অবশ্যই|থাকতে হবে'),
    c('not', 'नहीं होना|मत|बिना|सिर्फ|केवल|से ज़्यादा नहीं|থাকবে না|ছাড়া|শুধু|বেশি নয়|না হয়'),
    c('time', 'बजे तक|कल तक|आज तक|समय सीमा|টার মধ্যে|কালকের মধ্যে|আজকের মধ্যে|সময়সীমা'),
    c('tone', 'विनम्र|औपचारिक|सरल भाषा|आसान शब्द|বিনয়ী|আনুষ্ঠানিক|সহজ ভাষা|সহজ শব্দ'),
  ],
  example: [
    c('sample', W('like (?:the|last|our|my|that|this)|similar to|same style|same as|for example|such as|for instance|as in|the way (?:we|i|they)|sample|template|reference|in the style of')),
    c('avoid', W('not like|unlike|avoid the|do not make it like|not the usual')),
    c('sample', 'जैसा|जैसे|उदाहरण|नमूना|की तरह|মতো|যেমন|উদাহরণ|নমুনা'),
    c('loose', W('as usual|the usual|as always|you know the kind')),
  ],
  done: [
    c('check', W("it is (?:right|good|done|ready) (?:if|when)|it's (?:right|good|done|ready) (?:if|when)|i will (?:check|know|judge)|i'll (?:check|know|judge)|should be able to|must be able to|done when|success is|it works if|check that|i can tell|good enough (?:if|when)|will be happy if")),
    c('check', 'तब सही|तभी ठीक|मैं जांच|समझ सके|समझ आ जाए|ঠিক হবে যদি|আমি দেখব|বুঝতে পারে|বুঝতে পারলে'),
    c('loose', W('should be good|should be perfect|make it nice|make it good|best quality')),
  ],
  order: [],
};

const DIGIT = /\d|[०-९]|[০-৯]/u;

export function pieceAround(transcript: string, index: number, length: number): string {
  // Cut a window of about four words either side of the match, on word boundaries.
  let start = index;
  let spaces = 0;
  while (start > 0 && spaces < 5) {
    start--;
    if (/\s/.test(transcript[start])) spaces++;
  }
  if (start > 0) start++;
  let end = index + length;
  spaces = 0;
  while (end < transcript.length && spaces < 5) {
    if (/\s/.test(transcript[end])) spaces++;
    if (spaces < 5) end++;
  }
  return transcript.slice(start, end).trim();
}

export type PartRead = { score: Score; quote: string; groups: Set<string> };

export function readPart(part: Exclude<PartId, 'order'>, transcript: string): PartRead {
  const groups = new Set<string>();
  let quote = NOT_SAID;
  for (const cue of CUES[part]) {
    const m = cue.re.exec(transcript);
    if (!m) continue;
    groups.add(cue.group);
    if (quote === NOT_SAID && cue.group !== 'loose') quote = pieceAround(transcript, m.index, m[0].length);
    else if (quote === NOT_SAID) quote = pieceAround(transcript, m.index, m[0].length);
  }
  const strong = [...groups].filter((g) => g !== 'loose');
  const hasNumber = DIGIT.test(transcript);
  let score: Score = 0;
  switch (part) {
    case 'goal':
      score = groups.has('ask') ? (groups.has('why') ? 3 : transcript.trim().split(/\s+/).length >= 7 ? 2 : 1) : groups.has('why') ? 1 : 0;
      break;
    case 'context':
      score = strong.length >= 2 ? (hasNumber || strong.length === 3 ? 3 : 2) : strong.length === 1 ? (hasNumber ? 2 : 1) : 0;
      break;
    case 'reader':
      score = groups.has('named') ? (groups.has('about') ? 3 : 2) : groups.has('about') ? 2 : groups.has('loose') ? 1 : 0;
      break;
    case 'output':
      score = groups.has('form') ? ((1 + (groups.has('length') ? 1 : 0) + (groups.has('shape') ? 1 : 0)) as Score) : strong.length > 0 ? 1 : 0;
      break;
    case 'limits':
      score = strong.length >= 2 && (groups.has('not') || groups.has('time')) ? 3 : strong.length >= 1 ? 2 : groups.has('loose') ? 1 : 0;
      break;
    case 'example':
      score = strong.length >= 2 ? 3 : strong.length === 1 ? 2 : groups.has('loose') ? 1 : 0;
      break;
    case 'done':
      score = groups.has('check') ? (hasNumber ? 3 : 2) : groups.has('loose') ? 1 : 0;
      break;
  }
  if (score === 0) quote = NOT_SAID;
  return { score, quote, groups };
}

// What the hand-written rules see in a brief, part by part. The trained engine uses this as
// part of its input.
export function ruleReads(transcript: string): Record<string, { score: number; groups: string[]; quote: string }> {
  const out: Record<string, { score: number; groups: string[]; quote: string }> = {};
  for (const p of PART_IDS) {
    if (p === 'order') continue;
    const r = readPart(p, transcript);
    out[p] = { score: r.score, groups: [...r.groups], quote: r.quote };
  }
  return out;
}
