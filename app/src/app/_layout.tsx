import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getConfig, refreshAccount, syncProgress } from '../api.ts';
import { refreshQuota } from '../coach.ts';
import { FONT_FILES } from '../fonts.ts';
import { loadSecrets } from '../secrets.ts';
import { useTheme } from '../theme.ts';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const reduced = useReducedMotion();
  const { c, dark } = useTheme();
  // The splash stays up until the brand fonts are in, so no screen is ever drawn in the
  // phone's default font first. A font that fails to load does not block the app.
  const [fontsIn, fontsFailed] = useFonts(FONT_FILES);
  const ready = fontsIn || !!fontsFailed;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  useEffect(() => {
    // All of this is best effort: the app works the same with no network at all.
    loadSecrets().then(() => {
      getConfig();
      refreshQuota();
      refreshAccount().then(syncProgress);
    });
  }, []);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.ground }, animation: reduced ? 'fade' : 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="practice" options={{ animation: 'none' }} />
        <Stack.Screen name="progress" options={{ animation: 'none' }} />
        <Stack.Screen name="round/[id]" options={{ animation: reduced ? 'fade' : 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="free" options={{ animation: reduced ? 'fade' : 'slide_from_bottom', gestureEnabled: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
