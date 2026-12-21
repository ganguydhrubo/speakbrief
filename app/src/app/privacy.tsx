
import { S } from '../strings.ts';
import { space, useTheme } from '../theme.ts';
import { Card, Screen, TopBar, Txt } from '../ui.tsx';

export default function Privacy() {
  const { c } = useTheme();
  return (
    <Screen header={<TopBar title={S.privacy.title} />}>
      {S.privacy.points.map(([head, body]) => (
        <Card key={head} style={{ gap: space.xs }}>
          <Txt v="heading" accessibilityRole="header">
            {head}
          </Txt>
          <Txt color={c.soft}>{body}</Txt>
        </Card>
      ))}
    </Screen>
  );
}
