import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { FIRST_LESSON_ID } from '../content.ts';
import { APP_NAME, S } from '../strings.ts';
import { space, useTheme } from '../theme.ts';
import { Button, Icon, Label, Screen, Txt } from '../ui.tsx';

// The first run asks for nothing. One line, one button, and the learner is speaking.
export default function Welcome() {
  const { c } = useTheme();
  return (
    <Screen
      scroll={false}
      footer={
        <>
          <Button title={S.welcome.start} icon={<Icon name="mic" color={c.onAccent} />} onPress={() => router.replace({ pathname: '/round/[id]', params: { id: FIRST_LESSON_ID, first: '1' } })} />
          <Txt v="small" color={c.soft} style={{ textAlign: 'center' }}>
            {S.welcome.time}
          </Txt>
        </>
      }>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
        <Animated.View entering={FadeInDown.duration(500)} style={{ gap: space.l }}>
          <Label color={c.accent}>{APP_NAME}</Label>
          <Txt v="display" accessibilityRole="header">
            {S.welcome.title}
          </Txt>
          <Txt color={c.soft} style={{ fontSize: 19, lineHeight: 28 }}>
            {S.welcome.body}
          </Txt>
        </Animated.View>
      </View>
    </Screen>
  );
}
