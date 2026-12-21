# Research

Checked on 21 December 2026 from the makers' own pages, the app stores, npm and GitHub. "Not verified" means no source was found; nothing here was filled in from memory.

## 1. What to take and what to avoid (Duolingo, ELSA Speak, Speak, Headspace, Brilliant)

Principles only. No asset, wording or layout is copied.

| | What they do | Take | Avoid |
|---|---|---|---|
| **First run** | Duolingo gives a lesson first and asks for sign-up after, as "save your progress"; moving sign-up later lifted daily actives about 20% in their test. Speak makes onboarding a spoken conversation. ELSA, Headspace and Brilliant put a quiz, an account or a paywall before the first real value, and reviewers flag each as a drop-off risk. | The first screen is a microphone and one mission. The learner sees their first side by side before anything is asked. No sign-up at all in version 1. | Quizzes before value. Sign-up or price before the first result. Countdown timers. |
| **Daily loop** | Speak and Headspace split home into "next thing" and optional extras. Brilliant keeps lessons short on a visible path. | Home has one main button, today's 3-minute drill. Tracks and modes sit below it. | A home screen that makes the learner choose before they can start. |
| **Streak** | Duolingo: one lesson extends the streak, and the daily goal is separate (day-14 retention +3.3%). Duolingo, Speak and Brilliant all allow about two earned "freezes". A study of 859 streak designs found fear framing backfires when a streak breaks. Headspace lets you hide the streak. | One spoken brief keeps the streak. One missed day is forgiven automatically (a rest day, earned every 5 days, at most 2 held). Calm wording. | Loss-framed messages. A streak that falls to zero after one miss. Leagues and points as the main reward. |
| **Result screen** | ELSA shows a score with a three-colour breakdown per sound. Speak shows the model answer beside your attempt. Brilliant explains every miss. ELSA is criticised for marking things wrong with no reason or retry, and for harsh accent scoring. | Eight parts, each shown as a simple filled meter with one plain reason and the learner's own words. Always a "try again" on the same job. The first-versus-second comparison is the reward. | A bare number. A miss with no reason. Scoring the voice or accent: we score what was said, never how it sounded. |

Sources: blog.duolingo.com (improving-the-streak, how-duolingo-streak-builds-habit, streak-milestone-design-animation), taplytics.com/blog/duolingo-ab-test-onboarding, help.speak.com (Streak 101), help.headspace.com (run streak), brilliant.org/help (streak charge), elsaspeak.com/faqs, screensdesign.com showcases, mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs. The Duolingo and Headspace lesson-complete screens could not be verified from a source.

## 2. Rivals

| App | Where | What it is | Voice input? |
|---|---|---|---|
| Iro AI | iPhone, web. Android is a waitlist | 5-minute lessons, graded "Prompt Lab", streaks, leagues. $9.99 a month | No (voice is output only) |
| AiQ | Apple only | Daily prompting lessons, grades a written prompt. $4.99 a week | No |
| ai LaMo | Android, 100K+ installs, not updated since July 2024 | Lessons and quizzes | No |
| AI Skills | Apple only | Swipe micro-courses, quizzes | No |
| Agni | iPhone per search; its store page returned 404 today | Short lessons, a literacy score | Not verified |
| Owlymate | iPhone and Android (100+ installs, 2.4 stars) | Short lessons, certificates | No |
| Wispr Flow, Superwhisper, Typeless | All platforms incl. Android (1M+, 10K+, 500K+ installs) | Dictation. They turn speech into text; none teaches or scores what to say | Yes, but not coaching |

Closest in spirit, all typed: Prompt Trainer (web), PromptQuo (Chrome extension), Promptimize grader (web), CoddyKit "Learn AI Prompting" (a fixed before and after example), PromptIQ (Android).

**No direct rival was found** that does "speak a brief, see the real AI result, get scored, try again, compare the two". That is a search result, not proof none exists.

How our four differences stand:

1. **Voice first**: free ground among coaching apps. The risk is next door: the dictation apps already have the Android users and could add scoring.
2. **Real result, the learner's own two tries side by side**: not found anywhere. This is the strongest claim.
3. **Real jobs**: not a difference. Owlymate, Iro and others say the same. Treat it as expected.
4. **Android first, light, own language**: largely free ground. Four of the six lesson apps are Apple only; none found offers an Indian language.

## 3. The AI Fluency framework

By Rick Dakan and Joseph Feller, with Anthropic; licence **CC BY-NC-SA 4.0** (aifluencyframework.org, academy.claude.com). Non-commercial and share-alike, so its text must not go into an app that may ever earn money. SpeakBrief uses its own eight parts and six conversation skills, in its own words, and quotes nothing from the framework. This is not legal advice.

## 4. Tools, as checked today

| Choice in the brief | Finding | Decision |
|---|---|---|
| Expo, React Native, TypeScript | Expo SDK 58 (expo 58.1.4), React Native 0.88, React 19.3, New Architecture only, Android 7+ (minSdk 24). Needs JDK 17. | Keep. |
| Building the APK | `eas build --local` does not run on Windows and needs an Expo account. | `npx expo prebuild` then Gradle. No account. |
| expo-speech-recognition | 58.2.0, MIT, for SDK 58. Needs a development build (not Expo Go). On-device recognition needs Android 13+ and a language pack download. Android's recogniser is "not intended for continuous recognition" and has no documented 90-second mode. | Keep. The app restarts listening itself until 90 seconds and joins the pieces. |
| Hindi and Bengali speech | No current official list of the Android recogniser's languages was found. | The app asks the phone which languages it has and shows only those. No language is promised in store text until tested on a real phone. |
| SQLite or MMKV | react-native-mmkv 4 is not in Expo's pinned list for SDK 58; expo-sqlite is, and ships a key-value store. | `expo-sqlite/kv-store`. |
| Cloudflare Workers | Free: 100,000 requests a day, 10 ms CPU. KV allows only 1,000 writes a day and is not atomic. | Keep Workers. The daily counter is a SQLite-backed Durable Object (free plan), not KV. Wrangler 4. |
| Free AI: Groq | Published free limit: about 10 requests a minute and **100 a day per model** (console.groq.com/docs/rate-limits; the page's labelling is unclear, confirm in the Groq console). Does not keep request data by default. Strict JSON on `openai/gpt-oss-120b`. | **First choice**, see below. |
| Free AI: Google Gemini | Free text models exist (e.g. `gemini-3.5-flash-lite`), but the free limits are shown only inside the AI Studio dashboard: not verified. Free-tier content is used to improve Google's products and may be read by reviewers. The terms say the API must not be used in apps "directed at, or likely to be accessed by, minors". | Adapter is built, but **not the default**. |

### Which free AI, and why

**Groq (`openai/gpt-oss-120b`) is the default.** The deciding facts are about the learner, not speed: SpeakBrief is for ages 13 and up and promises privacy. Gemini's free tier fails both (no minors; content used for training). Groq keeps no request data by default.

The cost of that choice is honest and large: **100 requests a day is roughly 45 to 100 tries a day across all learners**, enough for the owner's testing and a small pilot, not for a public launch. The server therefore has a cap across all devices, and when it is reached the learner is told plainly and loses no try. A launch needs a paid plan with one of the providers; changing provider is one setting on the server. Hindi and Bengali quality on either model is not verified and must be measured with the test set (Step 2) once a key exists.

## 5. Five names

A live-site and store-search check only. It is not a domain registration or trademark check.

| | Name | Google Play exact match | .com | .app | Note |
|---|---|---|---|---|---|
| 1 | **BoloBrief** | none | does not resolve | does not resolve | "Bolo" is "speak" in Hindi and Bengali, easy in English. Cleanest result. |
| 2 | **BriefGym** | none | does not resolve | does not resolve | Says daily practice. Does not say "speak". |
| 3 | **SayBrief** | none | held, blank page | does not resolve | |
| 4 | **ClearAsk** | none | for sale | does not resolve | Says clarity, not voice. |
| 5 | **SpeakBrief** | none | registered and parked by someone | does not resolve | Clearest in English, but sits beside the big "Speak" app in store search. |

Ruled out because a live AI product already uses the name: TalkBrief, Kehdo, SayClear, AskWell. BriefWise is a live legal business.

The app is built with its name in one place (`app.json` and the strings file), so the owner's pick is a two-line change.
