import * as SecureStore from 'expo-secure-store';

/**
 * Small values kept on the phone: tokens in the secure keychain/keystore, plus the chosen language.
 * A failing keystore (locked device, wiped keys) never breaks a screen: reads return null and
 * writes are dropped, so the worst case is being asked to sign in again.
 */
export const storage = {
  async get(key: string): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string | null): Promise<void> {
    try {
      if (value === null) {
        await SecureStore.deleteItemAsync(key);
      } else {
        await SecureStore.setItemAsync(key, value);
      }
    } catch {
      // Nothing to do: the value simply is not remembered after a restart.
    }
  },
};

export const storageKeys = {
  session: 'payani.session',
  language: 'payani.language',
  recentSearch: 'payani.recentSearch',
} as const;
