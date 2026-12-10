import * as SecureStore from 'expo-secure-store';

export interface KeyValueStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string | null): Promise<void>;
}

/**
 * Small values kept on the phone in the secure keychain/keystore (tokens, the chosen language).
 * A failing keystore (locked device, wiped keys, the web preview) never breaks a screen: reads return null and
 * writes are dropped, so the worst case is being asked to sign in again.
 */
export const secureStorage: KeyValueStorage = {
  async get(key) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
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
