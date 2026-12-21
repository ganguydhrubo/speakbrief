import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { Lesson } from '../content.ts';
import { KIND_NAMES, S } from '../strings.ts';
import { radius, space, useTheme } from '../theme.ts';
import { Icon, Row, Txt, tap } from '../ui.tsx';

export function LessonRow({ lesson, best, showMode, locked }: { lesson: Lesson; best: number | null; showMode?: boolean; locked?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${lesson.title}. ${S.levels[lesson.level]}.${best !== null ? ` ${best}` : ''}${locked ? ` ${S.account.locked}` : ''}`}
      onPress={() => {
        tap();
        if (locked) router.push('/account');
        else router.push({ pathname: '/round/[id]', params: { id: lesson.id } });
      }}
      style={({ pressed }) => ({ backgroundColor: locked ? c.sunk : c.card, borderRadius: radius.l, borderWidth: 1, borderColor: c.line, padding: space.l, opacity: pressed ? 0.85 : 1 })}>
      <Row gap={space.m}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: best === null ? c.sunk : best >= 67 ? c.goodSoft : c.midSoft, alignItems: 'center', justifyContent: 'center' }}>
          {best === null ? (
            <Icon name={locked ? 'lock' : 'mic'} color={c.soft} size={20} />
          ) : (
            <Txt v="strong" maxFontSizeMultiplier={1.2} color={best >= 67 ? c.good : c.mid}>
              {best}
            </Txt>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="strong">{lesson.title}</Txt>
          <Txt v="small" color={c.soft}>
            {S.levels[lesson.level]} {'·'} {showMode && lesson.mode !== 'mission' ? S.modes[lesson.mode].name : KIND_NAMES[lesson.resultKind]}
          </Txt>
        </View>
        <Icon name={locked ? 'lock' : 'chevron'} color={c.soft} size={20} />
      </Row>
    </Pressable>
  );
}
