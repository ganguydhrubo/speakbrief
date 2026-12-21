import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { S } from './strings.ts';

const CHANNEL = 'daily-drill';

// One local notification a day at the time the learner picked. Nothing is sent from a server.
// Returns false when the phone would not allow notifications.
export async function setReminder(on: boolean, hour: number, minute: number): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!on) return true;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: S.notif.channel, importance: AndroidImportance.DEFAULT });
    }
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: S.notif.title, body: S.notif.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
    });
    return true;
  } catch {
    return false;
  }
}

export { clock, shift } from './reminderTime.ts';
