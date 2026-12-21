import { memo } from 'react';
import { ScrollView, View } from 'react-native';
import type { Result } from '../core.ts';
import { KIND_NAMES } from '../strings.ts';
import { radius, space, useTheme } from '../theme.ts';
import { Icon, Label, Row, Txt } from '../ui.tsx';

// Draws what the AI made as the thing itself: slides look like slides, a table like a table.
// The same component draws the first try, the second try and the lesson samples, so a
// side-by-side comparison is always like for like.
export const ResultView = memo(function ResultView({ result }: { result: Result }) {
  const { c } = useTheme();
  return (
    <View accessible={false} style={{ backgroundColor: c.card, borderRadius: radius.l, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
      <View style={{ paddingHorizontal: space.l, paddingVertical: space.m, backgroundColor:c.hero, marginBottom:space.m }}>
        <Label color={c.cta}>{KIND_NAMES[result.kind]}</Label>
      </View>
      <View style={{ paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}>
        <Body result={result} />
      </View>
    </View>
  );
});

function Body({ result: r }: { result: Result }) {
  const { c } = useTheme();
  switch (r.kind) {
    case 'slides':
      return (
        <>
          <Txt v="strong">{r.title}</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
            {r.slides.map((s, i) => (
              <View key={i} style={{ width: 232, minHeight: 148, backgroundColor: c.sunk, borderRadius: radius.s, padding: space.m, gap: space.s }}>
                <Txt v="label" color={c.soft}>
                  {i + 1} / {r.slides.length}
                </Txt>
                <Txt v="strong" style={{ fontSize: 16, lineHeight: 21 }}>
                  {s.title}
                </Txt>
                {s.bullets.map((b, j) => (
                  <Row key={j} gap={space.s} style={{ alignItems: 'flex-start' }}>
                    <Txt v="small" color={c.accent}>
                      {'•'}
                    </Txt>
                    <Txt v="small" color={c.soft} style={{ flex: 1 }}>
                      {b}
                    </Txt>
                  </Row>
                ))}
              </View>
            ))}
          </ScrollView>
        </>
      );
    case 'table':
      return (
        <>
          <Txt v="strong">{r.title}</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ borderRadius: radius.s, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
              <Row gap={0} style={{ backgroundColor: c.sunk, alignItems: 'stretch' }}>
                {r.columns.map((col, i) => (
                  <Cell key={i} text={col} head wide={r.columns.length <= 2} />
                ))}
              </Row>
              {r.rows.map((row, i) => (
                <Row key={i} gap={0} style={{ borderTopWidth: 1, borderTopColor: c.line, alignItems: 'stretch' }}>
                  {row.map((cell, j) => (
                    <Cell key={j} text={cell} wide={r.columns.length <= 2} />
                  ))}
                </Row>
              ))}
            </View>
          </ScrollView>
        </>
      );
    case 'email':
      return (
        <>
          <Txt v="strong">{r.subject}</Txt>
          <View style={{ height: 1, backgroundColor: c.line }} />
          <Txt v="small" style={{ fontWeight: '400', fontSize: 15, lineHeight: 22 }}>
            {r.body}
          </Txt>
        </>
      );
    case 'screen':
      return (
        <View style={{ alignSelf: 'center', width: 236, borderRadius: 28, borderWidth: 3, borderColor: c.ink, padding: space.m, gap: space.s, backgroundColor: c.ground }}>
          <View style={{ alignSelf: 'center', width: 56, height: 5, borderRadius: 3, backgroundColor: c.line, marginBottom: space.xs }} />
          <Txt v="label" color={c.soft} style={{ textAlign: 'center' }}>
            {r.title}
          </Txt>
          {r.elements.map((e, i) => (
            <ScreenElement key={i} type={e.type} label={e.label} />
          ))}
        </View>
      );
    case 'agents':
      return (
        <>
          <Txt v="strong">{r.title}</Txt>
          {r.agents.map((a, i) => (
            <View key={i} style={{ backgroundColor: c.sunk, borderRadius: radius.s, padding: space.m, gap: 4 }}>
              <Txt v="label" color={c.accent} style={{ textTransform: 'uppercase' }}>
                {a.role}
              </Txt>
              <Txt v="small" style={{ fontWeight: '400' }}>
                {a.does}
              </Txt>
              {a.handsTo ? (
                <Txt v="small" color={c.soft}>
                  {'→'} {a.handsTo}
                </Txt>
              ) : null}
            </View>
          ))}
          {r.approvals.map((a, i) => (
            <Row key={i} gap={space.s} style={{ alignItems: 'flex-start' }}>
              <Icon name="check" color={c.good} size={18} />
              <Txt v="small" style={{ flex: 1 }}>
                {a}
              </Txt>
            </Row>
          ))}
          {r.stopWhen ? (
            <Row gap={space.s} style={{ alignItems: 'flex-start' }}>
              <Icon name="stop" color={c.soft} size={18} />
              <Txt v="small" color={c.soft} style={{ flex: 1 }}>
                {r.stopWhen}
              </Txt>
            </Row>
          ) : null}
        </>
      );
    case 'doc':
      return (
        <>
          <Txt v="strong">{r.title}</Txt>
          {r.sections.map((s, i) => (
            <View key={i} style={{ gap: 2 }}>
              <Txt v="small" style={{ fontWeight: '700' }}>
                {s.heading}
              </Txt>
              <Txt v="small" color={c.soft} style={{ fontWeight: '400' }}>
                {s.body}
              </Txt>
            </View>
          ))}
        </>
      );
    case 'plan':
      return (
        <>
          <Txt v="strong">{r.title}</Txt>
          {r.steps.map((s, i) => (
            <Row key={i} gap={space.m} style={{ alignItems: 'flex-start' }}>
              <View style={{ alignItems: 'center', width: 14, paddingTop: 5 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} />
                {i < r.steps.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 22, backgroundColor: c.line, marginTop: 2 }} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: space.s }}>
                {s.when ? (
                  <Txt v="label" color={c.soft}>
                    {s.when}
                  </Txt>
                ) : null}
                <Txt v="small" style={{ fontWeight: '400' }}>
                  {s.what}
                </Txt>
              </View>
            </Row>
          ))}
        </>
      );
  }
}

function Cell({ text, head, wide }: { text: string; head?: boolean; wide?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ width: wide ? 132 : 108, paddingHorizontal: space.s, paddingVertical: space.s }}>
      <Txt v="small" color={head ? c.ink : c.soft} style={{ fontWeight: head ? '700' : '400', fontSize: 13, lineHeight: 18 }}>
        {text}
      </Txt>
    </View>
  );
}

function ScreenElement({ type, label }: { type: string; label: string }) {
  const { c } = useTheme();
  const small = { fontSize: 12, lineHeight: 16 } as const;
  switch (type) {
    case 'header':
      return (
        <Txt v="strong" style={{ fontSize: 15, lineHeight: 20 }}>
          {label}
        </Txt>
      );
    case 'input':
      return (
        <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 8, padding: space.s, backgroundColor: c.card }}>
          <Txt v="small" color={c.soft} style={small}>
            {label}
          </Txt>
        </View>
      );
    case 'button':
      return (
        <View style={{ backgroundColor: c.ink, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: space.m }}>
          <Txt v="small" color={c.ground} style={[small, { textAlign: 'center', fontWeight: '700' }]}>
            {label}
          </Txt>
        </View>
      );
    case 'image':
      return (
        <View style={{ height: 52, borderRadius: 8, backgroundColor: c.sunk, alignItems: 'center', justifyContent: 'center', padding: space.xs }}>
          <Txt v="small" color={c.soft} style={[small, { textAlign: 'center' }]}>
            {label}
          </Txt>
        </View>
      );
    case 'list':
      return (
        <View style={{ gap: 4 }}>
          <Txt v="small" style={small}>
            {label}
          </Txt>
          {[0.9, 0.7, 0.8].map((w, i) => (
            <View key={i} style={{ height: 6, width: `${w * 100}%`, borderRadius: 3, backgroundColor: c.line }} />
          ))}
        </View>
      );
    case 'card':
      return (
        <View style={{ borderRadius: 8, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: space.s }}>
          <Txt v="small" style={small}>
            {label}
          </Txt>
        </View>
      );
    default:
      return (
        <Txt v="small" color={c.soft} style={small}>
          {label}
        </Txt>
      );
  }
}
