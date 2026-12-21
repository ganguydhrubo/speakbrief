import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getConfig, refreshAccount, syncProgress } from '../api.ts';
import { refreshQuota } from '../coach.ts';
import { loadSecrets } from '../secrets.ts';
import { useTheme } from '../theme.ts';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { c, dark } = useTheme();
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    // All of this is best effort: the app works the same with no network at all.
    loadSecrets().then(() => {
      getConfig();
      refreshQuota();
      refreshAccount().then(syncProgress);
    });
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.ground }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="practice" options={{ animation: 'none' }} />
        <Stack.Screen name="progress" options={{ animation: 'none' }} />
        <Stack.Screen name="round/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="free" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
