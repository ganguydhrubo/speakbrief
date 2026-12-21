import { View } from 'react-native';
import { S } from '../strings.ts';
import { space, useTheme } from '../theme.ts';
import { Screen, TopBar, Txt } from '../ui.tsx';

export default function Privacy() {
  const { c } = useTheme();
  return (
    <Screen header={<TopBar title={S.privacy.title} />}>
      {S.privacy.points.map(([head, body]) => (
        <View key={head} style={{ gap: space.xs }}>
          <Txt v="heading" accessibilityRole="header">
            {head}
          </Txt>
          <Txt color={c.soft}>{body}</Txt>
        </View>
      ))}
    </Screen>
  );
}
