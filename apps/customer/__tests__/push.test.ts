import { createPayaniApi, DevicePlatform, memoryTokenStore } from '@payani/api';
import { registerForPush, unregisterPush, type KeyValueStorage } from '@payani/core';

import { pushTarget } from '@/lib/push';

const mockPermissions = { granted: true, canAskAgain: true };
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => mockPermissions),
  requestPermissionsAsync: jest.fn(async () => mockPermissions),
  getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test-device]' })),
}));

const mockEnvironment = { value: 'standalone' };
jest.mock('expo-constants', () => ({
  __esModule: true,
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
  default: {
    get executionEnvironment() {
      return mockEnvironment.value;
    },
    expoConfig: { extra: { eas: { projectId: '00000000-0000-4000-8000-000000000001' } } },
  },
}));

function memoryStorage(): KeyValueStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => {
      if (value === null) {
        values.delete(key);
      } else {
        values.set(key, value);
      }
    },
  };
}

function fakeApi() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const tokens = memoryTokenStore();
  tokens.set({
    accessToken: 'access',
    accessTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    refreshToken: 'refresh',
    refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const api = createPayaniApi({
    baseUrl: 'http://gateway',
    tokens,
    language: () => 'ta',
    fetch: async (request) => {
      const text = await request.text();
      calls.push({ method: request.method, url: request.url, body: text ? JSON.parse(text) : null });
      return new Response(null, { status: 204 });
    },
  });
  return { api, calls };
}

describe('push notifications', () => {
  it('registers the Expo token for the customer app and remembers it', async () => {
    const { api, calls } = fakeApi();
    const storage = memoryStorage();

    await registerForPush({ api, storage, storageKey: 'push', appName: 'customer' });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.url).toBe('http://gateway/api/notification/devices');
    expect(calls[0]?.body).toEqual({
      token: 'ExponentPushToken[test-device]',
      platform: DevicePlatform.Ios,
      appName: 'customer',
      languageCode: 'en',
    });
    expect(storage.values.get('push')).toBe('ExponentPushToken[test-device]');
  });

  it('does nothing without permission', async () => {
    const { api, calls } = fakeApi();
    mockPermissions.granted = false;
    mockPermissions.canAskAgain = false;
    try {
      await registerForPush({ api, storage: memoryStorage(), storageKey: 'push', appName: 'customer' });
    } finally {
      mockPermissions.granted = true;
      mockPermissions.canAskAgain = true;
    }

    expect(calls).toHaveLength(0);
  });

  it('unregisters the remembered token on sign-out', async () => {
    const { api, calls } = fakeApi();
    const storage = memoryStorage();
    storage.values.set('push', 'ExponentPushToken[test-device]');

    await unregisterPush({ api, storage, storageKey: 'push' });

    expect(calls[0]?.method).toBe('DELETE');
    expect(calls[0]?.url).toBe('http://gateway/api/notification/devices/ExponentPushToken%5Btest-device%5D');
    expect(storage.values.has('push')).toBe(false);
  });

  it('opens the screen a push is about', () => {
    expect(pushTarget({ type: 'booking', bookingId: 'b1' })).toEqual({
      pathname: '/booking/[bookingId]',
      params: { bookingId: 'b1' },
    });
    expect(pushTarget({ type: 'trip-started', tripId: 't1', bookingId: 'b1' })).toEqual({
      pathname: '/live/[tripId]',
      params: { tripId: 't1' },
    });
    expect(pushTarget({ type: 'hire-quote', requestId: 'r1' })).toEqual({
      pathname: '/hire/[requestId]',
      params: { requestId: 'r1' },
    });
    expect(pushTarget({ type: 'campaign' })).toBeNull();
    expect(pushTarget({ type: 'booking' })).toBeNull();
  });
});
