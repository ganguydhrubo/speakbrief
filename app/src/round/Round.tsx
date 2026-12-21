import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, BackHandler, Pressable, View, useWindowDimensions, PanResponder } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';
import { saveProgress } from '../api.ts';
import { askCoach, type Coached } from '../coach.ts';
import { readAloud } from '../voice.ts';
import { PartsMeter, ScoreDial } from '../components/Meter.tsx';
import { ResultView } from '../components/ResultView.tsx';
import { SpeakPanel } from '../components/SpeakPanel.tsx';
import { nextLesson, type Lesson } from '../content.ts';
import { NOT_SAID, briefScore, cleanForDisplay, levelFor, wantedSkills, wordCount, type Result, type SkillScore } from '../core.ts';
import { dayOf, finishRound, xpFor } from '../progress.ts';
import { getState, setState, useStore } from '../store.ts';
import { APP_NAME, S, SKILL_ASKS, SKILL_NAMES, fill } from '../strings.ts';
import { radius, space, springs, useTheme } from '../theme.ts';
import { Button, Card, Icon, Label, Mark, Pill, Row, Screen, TopBar, Txt, tap } from '../ui.tsx';

type Step = 'card' | 'speak' | 'thinking' | 'result' | 'gap' | 'side' | 'model' | 'end';

// One round of practice, from the mission card to the takeaway. `lesson` is null for free
// practice, where the learner brings their own job.
export function Round({ lesson, firstRun }: { lesson: Lesson | null; firstRun?: boolean }) {
  const { c } = useTheme();
  const locale = useStore((s) => s.settings.locale);
  const mode = lesson?.mode ?? 'free';
  const [step, setStep] = useState<Step>(lesson ? 'card' : 'speak');
  const [text, setText] = useState('');
  const [tries, setTries] = useState<Coached[]>([]);
  const [firstText, setFirstText] = useState('');
  const [addOnly, setAddOnly] = useState(true);
  const [hint, setHint] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ xp: number; streak: number; usedRest: boolean; earnedRest: boolean; levelUp: number | null } | null>(null);

  const first = tries[0];
  const second = tries[1];
  const last = tries[tries.length - 1];
  const secondTry = tries.length === 1 && step !== 'card';

  const leave = () => {
    if (step === 'card' || step === 'end' || tries.length === 0) {
      Speech.stop();
      if (router.canGoBack()) router.back();
      else router.replace('/');
      return true;
    }
    Alert.alert(S.round.quit, S.round.quitBody, [
      { text: S.round.quitNo, style: 'cancel' },
      {
        text: S.round.quitYes,
        style: 'destructive',
        onPress: () => {
          Speech.stop();
          if (router.canGoBack()) router.back();
          else router.replace('/');
        },
      },
    ]);
    return true;
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', leave);
    return () => sub.remove();
  });

  useEffect(() => () => void Speech.stop(), []);

  const send = async () => {
    const spoken = text.trim();
    if (wordCount(spoken) < 3) {
      setHint(S.errors.tooShort);
      return;
    }
    setHint(null);
    // On a second try where only the missing parts were added, the two pieces are one brief.
    const transcript = secondTry && addOnly && mode !== 'spot' && mode !== 'askback' ? `${firstText} ${spoken}` : spoken;
    setStep('thinking');
    const started = Date.now();
    const coached = await askCoach(
      {
        mode,
        transcript,
        mission: lesson?.situation ?? '',
        resultKind: lesson?.resultKind ?? 'doc',
        extraSkills: lesson?.extraSkills ?? [],
        given: lesson?.given,
        localeHint: locale,
      },
      lesson,
    );
    // Long enough to read the line on screen, so the result does not flash in.
    const wait = 700 - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (tries.length === 0) setFirstText(transcript);
    setTries((t) => [...t, coached]);
    setText('');
    tap('success');
    if (tries.length === 0) setStep(mode === 'spot' ? 'gap' : 'result');
    else setStep('side');
  };

  const finish = () => {
    if (!saved && first) {
      const best = second && briefScore(second.coach.scores) >= briefScore(first.coach.scores) ? second : first;
      const a = { missionId: lesson?.id ?? 'free', day: dayOf(new Date()), first: briefScore(first.coach.scores), best: briefScore(best.coach.scores) };
      const before = getState();
      setState((s) => ({ ...finishRound(s, a, best.coach.scores), firstRunDone: true }));
      // Sent to the account if there is one; a failure here costs nothing, it is sent next time.
      saveProgress();
      const after = getState();
      const lv = levelFor(after.xp).level;
      setSaved({
        xp: xpFor(a.first, a.best),
        streak: after.streak.count,
        usedRest: after.streak.usedRest,
        earnedRest: after.streak.rests + (after.streak.usedRest ? 1 : 0) > before.streak.rests,
        levelUp: lv > levelFor(before.xp).level ? lv : null,
      });
    }
    Speech.stop();
    setStep('end');
  };

  const note = (coached: Coached): string | null => {
    if (!coached.coach.safe) return S.round.unsafe;
    if (coached.source === 'live' || coached.source === 'own') return S.round.resultFromYou;
    if (coached.source === 'ownFailed') return S.errors.ownFailed;
    if (coached.source === 'fallback' && getState().ai) return S.errors.ownDown;
    if (coached.source === 'limit') return fill(S.errors.limit, { limit: coached.quota?.limit ?? 15 });
    if (coached.source === 'fallback') return S.errors.coachDown;
    return lesson ? S.round.resultSample : S.free.onPhone;
  };

  const header = <TopBar close={step !== 'card'} onBack={leave} title={lesson ? lesson.title : S.free.title} right={step !== 'card' && step !== 'end' ? <Steps step={step} /> : null} />;

  // 1. Mission card
  if (step === 'card' && lesson) {
    return (
      <Screen header={header} footer={<Button title={mode === 'spot' ? S.round.speakFault : mode === 'askback' ? S.round.speakAnswers : S.round.speak} icon={<Icon name="mic" color={c.onCta} />} onPress={() => setStep('speak')} />}>
        <Deal>
          <Row gap={space.s} style={{ flexWrap: 'wrap' }}>
            <Pill text={S.modes[lesson.mode].name} tone="accent" />
            <Pill text={S.levels[lesson.level]} />
          </Row>
          <Card tone="hero">
            <Row style={{justifyContent:'space-between'}}><Label color={c.cta}>{S.round.mission}</Label><Mark size={32} bubble={c.cta} bars={c.onCta} /></Row>
            <Txt v="heading" color={c.onHero} style={{ marginTop: space.s, fontSize: 22, lineHeight: 30 }}>
              {lesson.situation}
            </Txt>
          </Card>
          {mode === 'fix' ? (
            <Card>
              <Label>{S.round.weakGiven}</Label>
              <Txt style={{ marginTop: space.s, fontStyle: 'italic' }}>
                {'“'}
                {lesson.given}
                {'”'}
              </Txt>
            </Card>
          ) : null}
          {mode === 'askback' ? (
            <Card>
              <Label>{S.round.questions}</Label>
              {(lesson.given ?? '').split('\n').map((q, i) => (
                <Row key={i} gap={space.m} style={{ marginTop: space.m, alignItems: 'flex-start' }}>
                  <Txt v="strong" color={c.accent}>
                    {i + 1}
                  </Txt>
                  <Txt style={{ flex: 1 }}>{q}</Txt>
                </Row>
              ))}
            </Card>
          ) : null}
          {mode === 'spot' ? (
            <View style={{ gap: space.s }}>
              <Label>{S.round.faulty}</Label>
              <ResultView result={lesson.weakResult} />
            </View>
          ) : null}
          <View style={{ gap: space.s }}>
            <Label>{S.round.trains}</Label>
            {[...lesson.focus, ...lesson.extraSkills].map((id) => (
              <Row key={id} gap={space.m} style={{ alignItems: 'flex-start' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent, marginTop: 9 }} />
                <Txt style={{ flex: 1 }}>
                  <Txt v="strong">{SKILL_NAMES[id]}</Txt>
                  {'  '}
                  <Txt color={c.soft}>{SKILL_ASKS[id]}</Txt>
                </Txt>
              </Row>
            ))}
          </View>
        </Deal>
      </Screen>
    );
  }

  // 2 and 5. Speak (first try, or try again)
  if (step === 'speak') {
    const sendLabel = mode === 'spot' ? S.round.sendFault : mode === 'askback' ? S.round.sendAnswers : S.round.send;
    const canAdd = secondTry && mode !== 'spot' && mode !== 'askback';
    return (
      <Screen
        header={header}
        footer={
          <>
            {hint ? (
              <Txt v="small" color={c.mid} accessibilityRole="alert" style={{ textAlign: 'center' }}>
                {hint}
              </Txt>
            ) : null}
            <Button title={sendLabel} disabled={text.trim() === ''} onPress={send} />
          </>
        }>
        {lesson ? (
          <Txt v="strong" color={c.soft}>
            {lesson.situation}
          </Txt>
        ) : (
          <Txt v="heading">{S.free.body}</Txt>
        )}
        {mode === 'askback' && lesson ? (
          <View style={{ gap: space.xs }}>
            {(lesson.given ?? '').split('\n').map((q, i) => (
              <Txt key={i} v="small" color={c.ink}>
                {i + 1}. {q}
              </Txt>
            ))}
          </View>
        ) : null}
        {mode === 'fix' && lesson ? (
          <Txt v="small" color={c.soft} style={{ fontStyle: 'italic' }}>
            {'“'}
            {lesson.given}
            {'”'}
          </Txt>
        ) : null}
        {secondTry && first ? (
          <View style={{ gap: space.s }}>
            {canAdd ? (
              <Row gap={space.s}>
                <Choice text={S.round.addMissing} on={addOnly} onPress={() => setAddOnly(true)} />
                <Choice text={S.round.wholeAgain} on={!addOnly} onPress={() => setAddOnly(false)} />
              </Row>
            ) : null}
            <Row gap={space.s} style={{ flexWrap: 'wrap' }}>
              {first.coach.missing.map((id) => (
                <Pill key={id} text={`+ ${SKILL_NAMES[id]}`} tone="mid" />
              ))}
            </Row>
          </View>
        ) : null}
        <SpeakPanel value={text} onText={setText} placeholder={secondTry && addOnly ? S.round.addMissing : mode === 'spot' ? S.round.speakFault : S.round.tapToSpeak} />
      </Screen>
    );
  }

  if (step === 'thinking') {
    return (
      <Screen header={header} scroll={false}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl }}>
          <Thinking />
          <Txt v="heading" style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
            {getState().ai || (!lesson && getState().settings.coachUrl) ? S.round.thinking : S.round.thinkingPhone}
          </Txt>
          <SlowNote />
        </View>
      </Screen>
    );
  }

  // 3. Result
  if (step === 'result' && first) {
    return (
      <Screen header={header} footer={<Button title={S.round.seeGap} onPress={() => setStep('gap')} />}>
        <Animated.View entering={FadeInDown.duration(420)} style={{ gap: space.l }}>
          <Txt v="title">{S.round.resultTitle}</Txt>
          <Quote text={cleanForDisplay(firstText, locale)} />
          <ResultView result={first.coach.result} />
          <SourceNote text={note(first)} live={first.source === 'live' || first.source === 'own'} />
        </Animated.View>
      </Screen>
    );
  }

  // 4. The gap
  if (step === 'gap' && first) {
    const co = first.coach;
    const score = briefScore(co.scores);
    const weak = co.scores.filter((s) => co.missing.includes(s.skill));
    return (
      <Screen
        header={header}
        footer={
          <>
            <Button
              title={S.round.tryAgain}
              icon={<Icon name="mic" color={c.onCta} />}
              onPress={() => {
                setText('');
                setStep('speak');
              }}
            />
            <Button kind="ghost" title={lesson ? S.round.skipAgain : S.round.finish} onPress={() => (lesson ? setStep('model') : finish())} />
          </>
        }>
        <Animated.View entering={FadeIn.duration(300)} style={{ gap: space.l }}>
          {mode === 'spot' ? <Txt v="title">{co.scores[0]?.score >= 2 ? S.round.found : S.round.notFound}</Txt> : <Txt v="title">{S.round.gapTitle}</Txt>}
          <Row gap={space.l} style={{ alignItems: 'center' }}>
            <ScoreDial score={score} size={108} />
            <View style={{ flex: 1, gap: space.xs }}>
              <Label color={c.good}>{S.round.didWell}</Label>
              <Txt>{co.didWell}</Txt>
            </View>
          </Row>
          <PartsMeter scores={co.scores} />
          {mode === 'spot' ? <SourceNote text={first.source === 'live' || first.source === 'own' ? null : note(first)} live={false} /> : null}
          {weak.map((s, i) => (
            <Animated.View key={s.skill} entering={FadeInDown.delay(80 + i * 40).duration(260)}>
              <GapCard s={s} tip={co.fixes.find((f) => f.skill === s.skill)?.tip} />
            </Animated.View>
          ))}
          {!lesson ? <CleanBrief text={co.betterBrief} live={first.source === 'live' || first.source === 'own'} /> : null}
        </Animated.View>
      </Screen>
    );
  }

  // 6. Side by side
  if (step === 'side' && first && second) {
    const before: Result = mode === 'spot' && lesson ? lesson.weakResult : first.coach.result;
    return (
      <Screen header={header} footer={<Button title={lesson ? S.round.seeModel : S.round.finish} onPress={() => (lesson ? setStep('model') : finish())} />}>
        <SideBySide first={first} second={second} before={before} />
        {!lesson ? <CleanBrief text={second.coach.betterBrief} live={second.source === 'live' || second.source === 'own'} /> : null}
      </Screen>
    );
  }

  // 7. Model brief
  if (step === 'model' && lesson) {
    return (
      <Screen header={header} footer={<Button title={S.round.finish} onPress={finish} />}>
        <Animated.View entering={FadeInDown.duration(380)} style={{ gap: space.l }}>
          <View style={{ gap: space.xs }}>
            <Txt v="title">{S.round.modelTitle}</Txt>
            <Txt color={c.soft}>{S.round.modelBody}</Txt>
          </View>
          <ModelBrief text={lesson.modelBrief} />
          <PartsMeter scores={lesson.strongScores} />
          <View style={{ gap: space.s }}>
            <Label>{S.round.modelMakes}</Label>
            <ResultView result={lesson.strongResult} />
          </View>
        </Animated.View>
      </Screen>
    );
  }

  // 8. Round end
  if (step === 'end' && first) {
    const next = lesson ? nextLesson(lesson.id) : undefined;
    return (
      <Screen
        header={header}
        footer={
          firstRun ? (
            <Button title={S.round.goOn} onPress={() => router.replace('/setup')} />
          ) : (
            <>
              {next ? <Button title={S.round.next} onPress={() => router.replace({ pathname: '/round/[id]', params: { id: next.id } })} /> : !lesson ? <Button title={S.free.again} onPress={() => router.replace('/free')} /> : null}
              <Button kind={next || !lesson ? 'ghost' : 'primary'} title={S.round.home} onPress={() => router.replace('/')} />
            </>
          )
        }>
        <End lesson={lesson} first={first} second={second} last={last} saved={saved} />
      </Screen>
    );
  }

  return null;
}

const ORDER: Step[] = ['speak', 'result', 'gap', 'side', 'model'];

function Steps({ step }: { step: Step }) {
  const { c } = useTheme();
  const at = step === 'thinking' ? -1 : ORDER.indexOf(step);
  return (
    <Row gap={5} style={{ paddingRight: space.l }}>
      {ORDER.map((s, i) => (
        <View key={s} style={{ width: i === at ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i <= at ? c.accent : c.line }} />
      ))}
    </Row>
  );
}

function Choice({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={() => {
        tap('select');
        onPress();
      }}
      style={{ flex: 1, minHeight: 48, borderRadius: radius.s, borderWidth: 2, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : 'transparent', padding: space.s, justifyContent: 'center' }}>
      <Txt v="small" style={{ textAlign: 'center', fontWeight: on ? '700' : '500' }}>
        {text}
      </Txt>
    </Pressable>
  );
}

function Quote({ text }: { text: string }) {
  const { c } = useTheme();
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: space.m, gap: 2 }}>
      <Label>{S.round.yourWords}</Label>
      <Txt color={c.soft} style={{ fontStyle: 'italic' }}>
        {text}
      </Txt>
    </View>
  );
}

function SourceNote({ text, live }: { text: string | null; live: boolean }) {
  const { c } = useTheme();
  if (!text) return null;
  return (
    <Row gap={space.s} style={{ alignItems: 'flex-start' }}>
      {live ? <Icon name="check" color={c.good} size={18} /> : null}
      <Txt v="small" color={c.soft} style={{ flex: 1 }}>
        {text}
      </Txt>
    </Row>
  );
}

function GapCard({ s, tip }: { s: SkillScore; tip?: string }) {
  const { c } = useTheme();
  const said = s.quote && s.quote !== NOT_SAID;
  return (
    <Card style={{ gap: space.s, padding: space.l }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="heading">{SKILL_NAMES[s.skill]}</Txt>
        <Pill text={`${s.score} / 3`} tone={s.score === 0 ? 'low' : 'mid'} />
      </Row>
      <Txt>{s.reason}</Txt>
      <View style={{ backgroundColor: c.sunk, borderRadius: radius.s, padding: space.m, gap: 2 }}>
        <Label>{said ? S.round.youSaid : S.round.notSaid}</Label>
        {said ? (
          <Txt style={{ fontStyle: 'italic' }}>
            {'“'}
            {s.quote}
            {'”'}
          </Txt>
        ) : (
          <Txt color={c.soft}>{SKILL_ASKS[s.skill]}</Txt>
        )}
      </View>
      {tip ? (
        <Row gap={space.s} style={{ alignItems: 'flex-start' }}>
          <Icon name="arrowUp" color={c.accent} size={20} />
          <View style={{ flex: 1 }}>
            <Label color={c.accent}>{S.round.fixNext}</Label>
            <Txt>{tip}</Txt>
          </View>
        </Row>
      ) : null}
    </Card>
  );
}

function Deal({children}: {children:React.ReactNode}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => { p.value = withSpring(1,springs.smooth); }, [p]);
  const style = useAnimatedStyle(() => {
    const t = reduced ? 0 : 1-p.value;
    return {opacity:p.value, transform:[{perspective:850},{translateY:16*t},{rotateX:`${-5*t}deg`},{rotateZ:`${-2*t}deg`},{scale:1-0.045*t}]};
  });
  return <Animated.View style={[{gap:space.l},style]}>{children}</Animated.View>;
}

function Thinking() {
  return <Row gap={6} style={{height:78,alignItems:'center'}}>
    {Array.from({length:8},(_,i) => <PartBar key={i} i={i} />)}
  </Row>;
}

function PartBar({i}: {i:number}) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(i*40,withTiming(1,{duration:300,easing:Easing.out(Easing.cubic)}));
  },[p,i]);
  const style = useAnimatedStyle(() => {
    const t = reduced ? 0 : 1-p.value;
    return {
      opacity: i < 3 ? 1 : p.value,
      transform:[{translateX:t*(2.5 - Math.max(0,i-2))*19},{scaleY:1 + (i%3-1)*0.48*t}],
    };
  });
  return <Animated.View style={[{width:13,height:38,borderRadius:7,backgroundColor:i%3===2 ? c.cta : c.ink},style]} />;
}

// On a weak network the wait can be long; say so rather than leave the learner guessing.
function SlowNote() {
  const { c } = useTheme();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Txt color={c.soft} style={{ textAlign: 'center', minHeight: 50 }} accessibilityLiveRegion="polite">
      {slow ? S.round.slow : ''}
    </Txt>
  );
}

// The moment the app exists for: the same job, the learner's two briefs, and what each made.
function SideBySide({ first, second, before }: { first: Coached; second: Coached; before: Result }) {
  const { c } = useTheme();
  const a = briefScore(first.coach.scores);
  const b = briefScore(second.coach.scores);
  const [showing, setShowing] = useState<'before' | 'after'>('after');
  const {width} = useWindowDimensions();
  const dialSize = Math.max(58, Math.min(96, (width-182)/2));
  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_,g) => Math.abs(g.dx)>16 && Math.abs(g.dx)>2*Math.abs(g.dy),
    onPanResponderRelease: (_,g) => {
      if (Math.abs(g.dx)<30) return;
      tap('select');
      setShowing(g.dx < 0 ? 'after' : 'before');
    },
  }), []);

  const change = b > a ? fill(S.round.scoreUp, { n: b - a }) : b === a ? S.round.scoreSame : fill(S.round.scoreDown, { n: a - b });

  return (
    <View style={{ gap: space.l }}>
      <Txt v="title">{S.round.sideTitle}</Txt>
      <Card tone="hero" style={{ gap: space.m, paddingHorizontal:space.m }}>
        <View {...swipe.panHandlers}>
        <Row gap={space.xs} style={{ justifyContent: 'space-evenly' }}>
          <DialOnHero size={dialSize} score={a} label={S.round.before} muted />
          <Icon name="chevron" color={c.onHeroSoft} size={28} />
          <DialOnHero size={dialSize} score={b} from={a} label={S.round.after} />
        </Row>
        </View>
          <ScoreChange delta={b-a} label={change} />
      </Card>
      <PartsMeter scores={second.coach.scores} was={first.coach.scores} />
      <View {...swipe.panHandlers} style={{ flexDirection:'row', gap:space.m, alignItems:'stretch', marginVertical:space.s }}>
        <Thumb label={S.round.before} score={a} result={before} on={showing === 'before'} onPress={() => setShowing('before')} />
        <Thumb label={S.round.after} score={b} result={second.coach.result} on={showing === 'after'} onPress={() => setShowing('after')} />
      </View>
      <Animated.View key={showing} entering={FadeIn.duration(260)} style={{ gap: space.s }}>
        <Label color={showing === 'after' ? c.accent : c.soft}>{showing === 'after' ? S.round.after : S.round.before}</Label>
        <ResultView result={showing === 'after' ? second.coach.result : before} />
      </Animated.View>
      {second.source === 'live' || second.source === 'own' ? <SourceNote text={S.round.resultFromYou} live /> : <SourceNote text={second.coach.safe ? (second.source === 'phone' ? S.round.resultSample : second.source === 'ownFailed' ? S.errors.ownFailed : S.errors.coachDown) : S.round.unsafe} live={false} />}
    </View>
  );
}

function ScoreChange({delta,label}: {delta:number;label:string}) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {p.value = withDelay(100, withSpring(1,springs.smooth));},[p]);
  const style = useAnimatedStyle(() => {
    const t = reduced ? 0 : 1-p.value;
    return {opacity:p.value, transform:[{translateX: -16*t},{translateY: 9*t},{scale:1-0.15*t}]};
  });
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={label} style={{alignItems:'center'}}>
      <Animated.View style={[{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:space.s,backgroundColor:delta>0 ? c.cta : c.card,borderRadius:radius.pill,paddingHorizontal:space.l,paddingVertical:space.s},style]}>
        {delta > 0 && <Icon name="arrowUp" color={c.onCta} size={20} />}
        <Txt v="heading" style={{flexShrink:1,textAlign:'center',fontVariant:['tabular-nums']}} color={delta > 0 ? c.onCta : c.ink}>
          {delta>0 ? '+' + delta : label}
        </Txt>
      </Animated.View>
    </View>
  );
}

function DialOnHero({ score, from, label, muted, size }: { size: number; score: number; from?: number; label: string; muted?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.s }}>
      <View style={{ backgroundColor: c.card, borderRadius: 60, padding: 6 }}>
        <ScoreDial score={score} from={from ?? score} size={size} muted={muted} />
      </View>
      <Txt v="label" color={c.onHeroSoft} style={{ textTransform: 'uppercase' }}>
        {label}
      </Txt>
    </View>
  );
}

const THUMB_SCALE = 0.5;

// A half-size picture of a result. Two of these next to each other show the difference in
// shape at a glance; tapping one opens it at full size below.
function Thumb({ label, score, result, on, onPress }: { label: string; score: number; result: Result; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const reduced = useReducedMotion();
  const active = useSharedValue(on ? 1 : 0);
  useEffect(() => {active.value = withSpring(on ? 1 : 0, springs.smooth);}, [active,on]);
  const direction = label === S.round.before ? -1 : 1;
  const tilt = useAnimatedStyle(() => {
    const t = reduced ? 0 : 1-active.value;
    return { transform:[{ perspective:750 }, {rotateY:`${-6*t*direction}deg`}, {rotateZ:`${2.5*t*direction}deg`}, {translateY:6*t}, {scale:1-0.045*t}] };
  });
  return (
    <Animated.View style={[{flex:1},tilt]}>
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label}. ${fill(S.a11y.score, { n: score })}`}
      onPress={() => {
        tap('select');
        onPress();
      }}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ flex: 1, borderRadius: radius.m, borderWidth: 2, borderColor: on ? c.accent : c.line, backgroundColor: c.sunk, overflow: 'hidden' }}>
      <Row gap={4} style={{ justifyContent:'space-between', flexWrap:'wrap', paddingHorizontal:space.s, paddingVertical:space.s }}>
        <Txt v="label" style={{letterSpacing:0,flexShrink:1}} color={on ? c.accent : c.soft}>
          {label}
        </Txt>
        <Txt v="label" style={{letterSpacing:0}} color={c.ink}>
          {score}
        </Txt>
      </Row>
      <View style={{ height: 190, overflow: 'hidden' }} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {w > 0 ? (
          <View style={{ width: (w - 4) / THUMB_SCALE, transform: [{ scale: THUMB_SCALE }], transformOrigin: 'top left' }}>
            <ResultView result={result} />
          </View>
        ) : null}
      </View>
    </Pressable>
    </Animated.View>
  );
}

function ModelBrief({ text }: { text: string }) {
  const { c } = useTheme();
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    if (playing) {
      Speech.stop();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    // The model briefs are written in English, so they are read in English.
    readAloud(text, () => setPlaying(false));
  };
  return (
    <Card tone="accent" style={{ gap: space.m }}>
      <Txt style={{ fontSize: 18, lineHeight: 27 }}>{text}</Txt>
      <Button kind="primary" title={playing ? S.round.stop : S.round.listen} icon={<Icon name={playing ? 'stop' : 'play'} color={c.onCta} size={20} />} onPress={toggle} style={{ alignSelf: 'flex-start', minHeight: 48 }} />
    </Card>
  );
}

function CleanBrief({ text, live }: { text: string; live: boolean }) {
  const { c } = useTheme();
  const [copied, setCopied] = useState(false);
  return (
    <Card tone="accent" style={{ gap: space.m }}>
      <View style={{ gap: 2 }}>
        <Txt v="heading">{S.free.cleaned}</Txt>
        <Txt v="small" color={c.soft}>
          {live ? S.free.cleanedBody : S.free.cleanedBodyPhone}
        </Txt>
      </View>
      <Txt selectable>{text}</Txt>
      <Button
        title={copied ? S.free.copied : S.free.copy}
        icon={<Icon name={copied ? 'check' : 'copy'} color={c.onCta} size={20} />}
        onPress={async () => {
          await Clipboard.setStringAsync(text);
          tap('success');
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
        style={{ alignSelf: 'flex-start', minHeight: 48 }}
      />
    </Card>
  );
}

function End({ lesson, first, second, last, saved }: { lesson: Lesson | null; first: Coached; second?: Coached; last: Coached; saved: { xp: number; streak: number; usedRest: boolean; earnedRest: boolean; levelUp: number | null } | null }) {
  const { c } = useTheme();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [shareError, setShareError] = useState(false);
  const a = briefScore(first.coach.scores);
  const b = second ? briefScore(second.coach.scores) : a;

  const share = async () => {
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!(await Sharing.isAvailableAsync())) throw new Error('unavailable');
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: S.share.title });
    } catch {
      setShareError(true);
    }
  };

  return (
    <Animated.View entering={FadeInDown.duration(420)} style={{ gap: space.l }}>
      <View style={{ gap: space.s }}>
        <Label color={c.accent}>{S.round.endTitle}</Label>
        <Txt v="display">{lesson ? lesson.takeaway : last.coach.takeaway}</Txt>
      </View>
      {saved ? (
        <Row gap={space.s} style={{ flexWrap: 'wrap' }}>
          <Reward />
          <Pill text={fill(S.round.xp, { n: saved.xp })} tone="accent" />
          <Pill text={fill(S.round.streakDay, { n: saved.streak })} tone="good" />
          {saved.levelUp ? <Pill text={fill(S.round.levelUp, { n: saved.levelUp })} tone="mid" /> : null}
        </Row>
      ) : null}
      {saved?.usedRest ? <Txt color={c.soft}>{S.round.restUsed}</Txt> : null}
      {saved?.earnedRest ? <Txt color={c.soft}>{S.round.restEarned}</Txt> : null}

      {second ? (
        <>
          <View ref={card} collapsable={false} style={{ backgroundColor: c.hero, borderRadius: radius.l, padding: space.xl, gap: space.l }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="heading" color={c.onHero}>
                {APP_NAME}
              </Txt>
              <Txt v="label" color={c.onHeroSoft}>
                {S.share.line}
              </Txt>
            </Row>
            <Row style={{ justifyContent: 'space-evenly', alignItems: 'flex-end' }}>
              <ShareNumber n={a} label={S.round.before} color={c.onHeroSoft} />
              <Icon name="chevron" color={c.onHeroSoft} size={32} />
              <ShareNumber n={b} label={S.round.after} color={c.onHero} big />
            </Row>
            <Txt v="small" color={c.onHeroSoft} style={{ textAlign: 'center' }}>
              {wantedSkills(lesson?.mode ?? 'free', lesson?.extraSkills ?? [])
                .filter((id) => (second.coach.scores.find((s) => s.skill === id)?.score ?? 0) > (first.coach.scores.find((s) => s.skill === id)?.score ?? 0))
                .map((id) => `+ ${SKILL_NAMES[id]}`)
                .join('   ')}
            </Txt>
            <Txt v="label" color={c.onHeroSoft} style={{ textAlign: 'center' }}>
              {S.share.foot}
            </Txt>
          </View>
          <Button kind="quiet" title={S.round.share} icon={<Icon name="share" color={c.ink} size={20} />} onPress={share} />
          {shareError ? (
            <Txt v="small" color={c.mid} accessibilityRole="alert">
              {S.errors.share}
            </Txt>
          ) : null}
        </>
      ) : null}
    </Animated.View>
  );
}

function ShareNumber({ n, label, color, big }: { n: number; label: string; color: string; big?: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Txt v="display" maxFontSizeMultiplier={1} color={color} style={{ fontSize: big ? 72 : 44, lineHeight: big ? 78 : 50 }}>
        {n}
      </Txt>
      <Txt v="label" color={color} style={{ textTransform: 'uppercase' }}>
        {label}
      </Txt>
    </View>
  );
}

function Reward() {
  const { c } = useTheme();
  return <View pointerEvents="none" style={{position:'absolute',top:-8,left:48,width:1,height:1}}>
    {[-3,-2,-1,0,1,2,3].map(i=><Petal key={i} i={i} color={c.cta} />)}
  </View>;
}
function Petal({i,color}:{i:number;color:string}) {
  const p = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(() => {p.value = withTiming(1,{duration:560});},[p]);
  const style = useAnimatedStyle(() => ({
    opacity:reduced ? 0 : 1-p.value,
    transform:[{translateX:i*15*p.value},{translateY: -Math.sin(p.value*2.6)*(54-6*Math.abs(i))},{rotate:`${i*78*p.value}deg`}],
  }));
  return <Animated.View style={[{position:'absolute',width:5,height:10,borderRadius:1,backgroundColor:color},style]} />;
}
