import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const REMINDER_KEY = 'practice_reminder';

// Expo Go on Android has no usable notification channel manager. Calling it
// rejects with a native NullPointerException, so channels are best-effort and
// every notification call is guarded against unhandled rejections.
let channelsReady = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const createChannel = async (id, name) => {
  try {
    await Notifications.setNotificationChannelAsync(id, {
      name,
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0866F5',
    });
    return true;
  } catch (_) {
    return false;
  }
};

export const requestPermissions = async () => {
  if (!Device.isDevice) return false;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    const status =
      existing === 'granted'
        ? existing
        : (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return false;

    if (Platform.OS === 'android') {
      const reminders = await createChannel('practice-reminders', 'Practice Reminders');
      const assignments = await createChannel('assignments', 'New Assignments');
      channelsReady = reminders && assignments;
    }
    return true;
  } catch (_) {
    return false;
  }
};

export const scheduleDailyReminder = async (hour = 18, minute = 0) => {
  await cancelDailyReminder();
  const granted = await requestPermissions();
  if (!granted) return null;
  // Expo SDK 54+ requires typed notification triggers. A channelId is only
  // valid when the channel actually exists on this device.
  const trigger = {
    type: Notifications.SchedulableTriggerInputTypes.DAILY,
    hour,
    minute,
    ...(Platform.OS === 'android' && channelsReady
      ? { channelId: 'practice-reminders' }
      : {}),
  };
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'ExamPrep NG 📚',
        body: 'Time to practice! A few questions a day keeps the exam anxiety away.',
        data: { type: 'practice_reminder' },
      },
      trigger,
    });
    await AsyncStorage.setItem(REMINDER_KEY, JSON.stringify({ id, hour, minute, enabled: true }));
    return id;
  } catch (_) {
    return null;
  }
};

export const cancelDailyReminder = async () => {
  try {
    const data = await AsyncStorage.getItem(REMINDER_KEY);
    if (data) {
      const { id } = JSON.parse(data);
      if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    }
  } catch (_) {
    // Storage may hold a malformed value from an older build; keep going.
  }
  await AsyncStorage.setItem(REMINDER_KEY, JSON.stringify({ enabled: false, hour: 18, minute: 0 }));
};

export const getReminderSettings = async () => {
  try {
    const data = await AsyncStorage.getItem(REMINDER_KEY);
    return data ? JSON.parse(data) : { enabled: false, hour: 18, minute: 0 };
  } catch (_) {
    return { enabled: false, hour: 18, minute: 0 };
  }
};

export const notifyNewAssignment = async (className, subject, topic) => {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `New Assignment: ${className}`,
        body: `${subject} - ${topic}. Tap to start practicing!`,
        data: { type: 'new_assignment', className, subject, topic },
      },
      trigger: null,
    });
  } catch (_) {
    // Local alerts are optional; never break the class screen over them.
  }
};

// Cloud push needs an EAS project id. Expo Go without `eas init` can still show
// local assignment alerts (see notifyNewAssignment), but cannot get a push token.
export const registerForPushNotifications = async (projectId) => {
  if (!(await requestPermissions())) return null;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    await AsyncStorage.setItem('expoPushToken', data);
    return data;
  } catch (_) {
    return null;
  }
};

export const addNotificationListener = (cb) =>
  Notifications.addNotificationReceivedListener(cb);

export const addNotificationResponseListener = (cb) =>
  Notifications.addNotificationResponseReceivedListener(cb);
