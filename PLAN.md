# Plan

## Layout of the project

| Folder | What is in it |
|---|---|
| `shared/` | The skill model, the coach prompt, the reply checker, the quote rule, the score maths and the phone's own rule-based coach. Plain TypeScript with no dependencies; the app, the server and the tests all import it. |
| `server/` | The Cloudflare Worker: holds the key, counts tries, calls the model, checks the reply. |
| `content/` | The lessons as JSON, one file per track. `scripts/check-content.ts` checks every file. |
| `eval/` | The 40 test briefs with a careful person's scores, and the runner that measures a coach against them. |
| `app/` | The Expo app. |

## Screens

1. **First run**: one line of welcome, then straight into mission one. Nothing is asked until the first side by side has been seen; then the reminder time and the language.
2. **Home**: today's drill (the one main button), streak, tries left today, this week's brief score, the six tracks.
3. **Track**: its missions from easy to hard, each with its best score.
4. **Mission card**: the situation in two lines, the parts this lesson trains.
5. **Speak**: one big microphone, a 90-second ring, the live transcript; type or edit instead.
6. **Result**: what the AI made from those words, drawn as the real thing (slides, table, email, screen, agent team, document, plan).
7. **The gap**: the eight-part meter fills in; the two or three missing parts in plain words with the learner's own sentence.
8. **Try again**: speak only the missing parts, or the whole brief.
9. **Side by side**: first result and second result together, with the score change. The moment the app exists for.
10. **Model brief**: one strong brief to listen to and read.
11. **Round end**: the takeaway, streak, skill progress, share card.
12. **Practice**: the four modes (Mission, Fix the brief, The AI asks back, Spot the mistake) and Free practice.
13. **Free practice**: the learner's own job; score, and a cleaned brief to copy into any AI tool.
14. **Progress**: the fourteen skills, level, streak, this week's score.
15. **Settings**: reminder time, speaking language, theme, privacy page, anonymous counts (off unless agreed), erase my data.

## Data shapes

All in `shared/types.ts` and `shared/content.ts`.

- `CoachRequest`: device id (random, made on the phone), mode, transcript, the mission text, the result kind, extra skills, a language hint.
- `CoachResponse`: language, safe, `result` (one of seven kinds), `scores` (skill, 0 to 3, reason, quote), `missing`, `didWell`, `fixes` (at most two), `betterBrief`, `takeaway`.
- `CoachReply`: the response with today's quota, or a kind error (`limit`, `bad_request`, `coach_unavailable`).
- `Mission`: id, level, mode, title, situation, result kind, focus parts, a typical weak brief with its result and scores, the model brief with its result and scores, takeaway.
- On the phone: attempts (mission, date, both scores), skill totals, streak, settings. Text of past attempts stays on the phone; audio is never kept.

## Rules the code enforces, not just the prompt

- A quote that is not an exact piece of the transcript cannot leave the server (`shared/validate.ts`); the first such reply is refused and asked again, the second has the quote removed.
- At most two fixes, never the word "wrong", every skill present once.
- A failed coach call gives the try back.
- The learner's words are never logged.

## Risks

| Risk | What is done about it |
|---|---|
| The free AI allowance (about 100 requests a day) is far too small for a public launch. | A cap across all devices with an honest message; every lesson works with no AI call; the owner is told a paid plan is needed before launch. |
| Android's recogniser stops after a pause and has no 90-second mode. | The app restarts it and joins the pieces. Must be proved on a real phone. |
| Hindi and Bengali: recogniser support and model quality are both unverified. | The app lists only what the phone reports; the test set has Hindi and Bengali briefs; no language is claimed untested. |
| The coach disagrees with a careful person. | The 40-brief test set and the 85% target. Cannot be measured until the owner provides a key. |
| On-device recognition needs Android 13+ and a download. | Falls back to the phone's online recogniser and says so, because then the audio goes to the phone maker's speech service. |
| A device id can be reset to get more tries. | Accepted in version 1; the cap across all devices bounds the cost. |
| Gemini's terms exclude under-18s. | Groq is the default; Gemini is an adapter the owner can choose knowingly. |
| This PC has JDK 25 only; React Native 0.88 needs JDK 17. | A JDK 17 is unpacked inside the project's `tools/` folder, not installed system-wide. |
