import { DevicePlatform, type PayaniApi } from '@payani/api';
import { i18next } from '@payani/i18n';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { KeyValueStorage } from './storage';

/** Which app registers: Notification Service sends customer messages only to "customer" devices. */
export type PushAppName = 'customer' | 'driver';

export interface PushOptions {
  api: PayaniApi;
  storage: KeyValueStorage;
  /** Where this device's push token is kept, so sign-out can unregister it. */
  storageKey: string;
  appName: PushAppName;
}

/** The `data` of a Payani push, for example { type: "booking", bookingId: "..." }. */
export type PushData = Record<string, string>;

/** Android shows pushes in this channel; Notification Service sends with the same id. */
export const pushChannelId = 'default';

/** Show pushes as banners while the app is open too (the trip-started push matters most then). */
export function showPushesInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/**
 * Asks for permission and returns this device's Expo push token, or null when pushes cannot work here: permission
 * refused, a simulator, Expo Go on Android (no remote pushes since SDK 53) or no EAS project id yet (`eas init`).
 */
export async function getPushToken(): Promise<string | null> {
  if (Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return null;
  }

  const id = projectId();
  if (!id) {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(pushChannelId, {
      name: 'Payani',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) {
    return null;
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId: id });
    return token.data;
  } catch {
    // Simulators and devices without Google Play services have no push token.
    return null;
  }
}

/** Registers this device with Notification Service in the current language. Failures are silent: pushes are extra. */
export async function registerForPush({ api, storage, storageKey, appName }: PushOptions): Promise<void> {
  const token = await getPushToken();
  if (!token) {
    return;
  }

  const { response } = await api.notification.POST('/api/notification/devices', {
    body: {
      token,
      platform: Platform.OS === 'ios' ? DevicePlatform.Ios : DevicePlatform.Android,
      appName,
      languageCode: i18next.language || 'en',
    },
  });
  if (response.ok) {
    await storage.set(storageKey, token);
  }
}

/** Call before signing out (the request needs the user's token): the device stops getting their messages. */
export async function unregisterPush({
  api,
  storage,
  storageKey,
}: Omit<PushOptions, 'appName'>): Promise<void> {
  const token = await storage.get(storageKey);
  if (!token) {
    return;
  }

  await api.notification
    .DELETE('/api/notification/devices/{token}', { params: { path: { token } } })
    .catch(() => undefined);
  await storage.set(storageKey, null);
}

/**
 * Keeps the device registered while signed in: after sign-in, at start-up and whenever the language changes (pushes
 * are written in the device's language).
 */
export function usePushRegistration(options: PushOptions & { signedIn: boolean; language: string }): void {
  // The caller reads signedIn from its session store. Calling the store hook here, through a parameter not named
  // use..., lets the React Compiler skip it on later renders, which changes the hook order and crashes the app.
  const { api, storage, storageKey, appName, signedIn, language } = options;

  useEffect(() => {
    if (!signedIn) {
      return;
    }
    registerForPush({ api, storage, storageKey, appName }).catch(() => undefined);
  }, [signedIn, language, api, storage, storageKey, appName]);
}

/** Calls `open` with the data of a push the user tapped, including the one that launched the app. */
export function usePushTaps(open: (data: PushData) => void): void {
  useEffect(() => {
    let active = true;
    const handle = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      if (active && data && typeof data === 'object') {
        open(
          Object.fromEntries(
            Object.entries(data).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
          ),
        );
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(handle);
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => {
      active = false;
      subscription.remove();
    };
  }, [open]);
}
