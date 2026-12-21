# SpeakBrief app: full redesign brief

Paste this whole file to the AI that will build the design. It is written to be followed without any other context.

---

## Your job

Redesign every screen of the SpeakBrief Android app so it looks and moves like a premium, hand-crafted product, and matches the brand of the website https://speakbrief.dhruboai.agency/ exactly. Today the app works and already uses the brand colours, the Inter and Instrument Serif fonts, the logo and orange buttons, but the owner's verdict is that it still looks plain and machine-made: flat cards on a flat background, static screens, no depth, no motion worth noticing, nothing anyone would show a friend. Treat the current screens as a wireframe, not as a design to polish. Redraw every screen. Change how it looks and feels. Do not change what it does.

The bar: it should look like the work of a top product studio, the kind of app that wins design awards and that people pay for on sight. If a screen could be mistaken for a default template, it is not finished.

The code is in `C:\sb\app` (Expo SDK 58, React Native 0.88, Expo Router, Reanimated 4, react-native-svg). Read `C:\sb\HANDOFF.md` and `C:\sb\app\AGENTS.md` first. Open the website and study it before you draw anything: the app must feel like the same product.

## Hard rules

1. **Looks only.** Do not change scoring, lessons, accounts, coupons, speech, storage, routes or any text meaning. Files you should not need to edit: `core.ts`, `coach.ts`, `api.ts`, `progress.ts`, `store.ts`, `content.ts`, `useSpeech.ts`, `secrets.ts`, everything in `server/`, `shared/`, `content/`, `eval/`.
2. **Fast.** Cold start under 1.5 s on a mid-range phone. 60 frames a second on every screen and transition. All animation runs on the UI thread (Reanimated worklets or Skia). No animation driven by React state. No layout animation on long lists. APK may grow by 4 MB at most.
3. **Works offline.** Every font, image, 3D asset and sound ships inside the app. Nothing is fetched for the design.
4. **Accessible.** Keep every `accessibilityLabel`, role and live region. Text contrast stays at 4.5:1 or better (the test in `src/app.test.ts` checks the palette; extend it for new colours). Touch targets stay 48 dp or larger. Large-text setting must still work on a 5-inch screen. Honour the phone's "reduce motion" setting: with it on, replace movement with simple fades.
5. **Light and dark.** Both must look designed, not inverted.
6. **Windows build limits.** The project builds on Windows from a short path. `react-native-gesture-handler` is deliberately left out of the Android build (long file paths break it), so do not add it or anything that needs it. Before adding any library with native code, confirm it builds on Windows from `C:\sb` and say why it is worth its size. `@shopify/react-native-skia` is allowed if it builds; if it does not, fall back to react-native-svg plus Reanimated.
7. **No look-alike of any other app.** No Duolingo green, no generic purple gradients, no glass cards on a dark dashboard, no emoji as icons, no stock illustrations.
8. Run `npx tsc --noEmit`, `npx expo lint` and the tests before you say you are done, and prove the result with screenshots and a screen recording from the emulator of every screen in light and dark.

## Brand (taken from the live website, do not invent new ones)

| Token | Value | Use |
|---|---|---|
| Ink | `#14213D` | Main text, dark surfaces, dark buttons |
| Paper | `#FBF7F0` | Light background |
| Saffron | `#FFB454` (button shade `#FFAE42`) | The one bright colour: main buttons, highlights, logo bars |
| Rust | `#9A4508` | Small accent text, labels, live "listening" state |
| Green | `#17694A` | Good scores, success |
| Body text | `#455069` | Secondary text on paper |
| Hairline | Ink at 15% | Borders and dividers |
| Selection / glow | `#FFCB77`, `#FFBE62` fading to clear | Warm aura behind hero objects |

Dark mode: ground `#0C1322`, surface `#172238`, text `#F4EFE6`, saffron stays `#FFB454`.

**Type.** Inter for everything (weights 400, 500, 600, 700; headings tight, about -6% letter spacing, balanced line breaks). Instrument Serif Italic for the one emphasised phrase in a headline, set about 18% larger than the sans beside it, exactly as the website does with "Say it once, *get it right.*" Use the italic serif sparingly: one phrase per screen at most. Small labels are 12.5 px, weight 700, uppercase, wide letter spacing (+13%). The fonts are already bundled and loaded (`src/fonts.ts`, `src/app/_layout.tsx`), and the logo is already a component (`Mark` and `Wordmark` in `src/ui.tsx`).

**Shapes.** Cards 28 px radius. Buttons are full pills, 56 to 60 px tall. Main button: saffron with ink text. Second button: ink with white text. Round icon buttons: 36 px circle with a 1.4 px ink outline. Press state: scale to 0.97.

**Logo.** A speech bubble with three rising bars (a voice level that is also a score going up). Use this exact drawing, in ink with saffron bars on light surfaces and saffron with ink bars on dark ones:

```svg
<svg viewBox="0 0 40 38"><path fill="#14213D" d="M0 9Q0 1 8 1H32Q40 1 40 9V21Q40 29 32 29H20L10 36Q8 37 8 35V29Q0 29 0 21Z"/><path stroke="#FFB454" stroke-width="4.6" stroke-linecap="round" d="M11.7 17v4m8.3-9v9m8.3-14v14"/></svg>
```

The wordmark is "SpeakBrief" in Inter 700 with -5.8% letter spacing, set beside the mark. The app icon and splash already use this logo; keep them.

**Signature details from the site to carry over:** the saffron brush "swash" that sweeps in under the italic phrase; the soft warm aura behind the hero object; the 3D pair of chat bubbles with a waveform (`/assets/voice.webp` on the site); thin wire lines fading out behind the hero.

## The idea that should drive the design

The product is about a voice turning into a clear brief, and a score rising. So the three bars of the logo are the living element of the whole app: they are the microphone level while you speak, the loading state while the brief is scored, the score parts on the result, and the streak on Home. One motif, used everywhere, is what will make this feel designed instead of assembled.

## Screens to design (all of them)

Routes are in `src/app/`; the lesson flow is `src/round/Round.tsx`; shared pieces are `src/ui.tsx` and `src/components/`.

1. **Splash to Welcome** (`welcome.tsx`). The logo bars rise one by one, the bubble settles, the wordmark slides out, then the headline "Say it once, *get it right.*" builds word by word with the swash sweeping under the italic phrase. A 3D bubble object floats behind with the warm aura and reacts gently to tilting the phone. One button: "Try your first one".
2. **Mission card** (start of a round). The scenario arrives like a card dealt onto a desk, with depth and a soft shadow.
3. **Speak** (`components/SpeakPanel.tsx`). The hero moment. A large live voice visual built from the logo bars that responds to real microphone level (the `level` value, 0 to 1, already exists), a 90-second ring, words appearing as they are heard with the newest word highlighted. Clear states: idle (slow breathing), listening (rust accent, live bars), no speech heard, microphone refused. Typing instead must stay one tap away.
4. **Scoring wait.** One to two seconds of the bars sorting themselves into the eight brief parts. Never a spinner.
5. **Result and score** (`components/Meter.tsx`, `ResultView.tsx`). The score counts up with a spring and a haptic tick, the dial draws itself, the eight parts (Goal, Context, Reader, Output, Limits, Example, Done check, Order) light up one at a time, missing ones stay hollow and pulse once.
6. **What was missing, try again, second try.** Missing parts slide into the brief where they belong.
7. **Side by side** (first brief vs better brief, for example 17 vs 83). The best screen in the app: two results as tilted cards in 3D space that the learner swipes between, the score gap shown as "+66" flying from one to the other.
8. **Model brief** with a play button, and **round end** with the points gained. A restrained celebration: saffron paper shapes, under one second, no generic confetti.
9. **Home / Today** (`index.tsx`). Wordmark header, today's drill as a deep ink hero card with the 3D object, streak, weekly score dial, six lesson tracks each with its own small drawn emblem in the brand style.
10. **Track and lesson list** (`track/[id].tsx`, `components/LessonRow.tsx`), with locked lessons clearly but quietly marked.
11. **Practice, Free practice, Progress** (`practice.tsx`, `free.tsx`, `progress.tsx`). Progress should be a real chart of scores over time, drawn in on entry.
12. **Account, sign-in by email code, coupon, plan** (`account.tsx`), **Connect your own AI** (`connect.tsx`), **Settings, Setup, Privacy**. Forms must feel as finished as the hero screens: proper input focus states, a six-box code entry, inline errors.
13. **Bottom navigation** (`components/BottomNav.tsx`). A floating pill bar with an indicator that slides and stretches between tabs.
14. **Empty, loading, error and offline states** for every screen above.

## Motion system (define it once, use it everywhere)

- Three springs only: *snappy* for presses and toggles, *smooth* for screen and card movement, *bouncy* for rewards. Write them as shared constants.
- Shared-element transitions: a lesson row grows into the mission card; the Home hero card grows into the round.
- Staggered entrances of 30 to 50 ms per item, each item moving no more than 16 px.
- Scroll-linked headers that shrink the title into the bar.
- Haptics matched to motion: light on press, a tick as each score part lands, success at round end.
- Every animation under 600 ms unless it is the Welcome intro (under 2.2 s, skippable by tapping).
- Nothing loops forever except the idle microphone breathing.

## 3D and depth, without slowing the app

- Do not ship a full 3D engine. Get depth from: pre-rendered 3D images of the bubble object from several angles (or a short transparent image sequence) moved with the phone's tilt sensor for parallax; layered shadows; perspective transforms on cards (`rotateX`, `rotateY` with `perspective`); and, if Skia builds, one shader for the warm aura and a soft grain on paper.
- Any 3D image must be WebP, under 150 KB each, and match the site's bubble object in material and lighting.
- Tilt effects stay within 6 degrees and switch off when "reduce motion" is on or the battery saver is active.

## What to hand back

1. A short design note: the system (colours, type scale, spacing, radii, motion constants) and the one idea behind it.
2. The working code in `C:\sb\app`, with all design tokens in `src/palette.ts` and `src/theme.ts` and all shared pieces in `src/ui.tsx`.
3. An emulator APK (x86_64) and a phone APK (arm64), both installed and opened to prove they start.
4. Screenshots of every screen in light and dark, one screen recording of the full first run, and measured cold start and frame rate.
5. An honest list of anything not finished or not tested.

## How it will be judged

- A stranger shown one screenshot should say which website it belongs to.
- Nothing on any screen looks like a default component.
- The Speak, Score and Side-by-side screens each have one moment people would want to show someone.
- It still opens in about a second and never drops frames on a mid-range phone.
