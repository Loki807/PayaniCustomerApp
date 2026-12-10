import { secureStorage } from '@payani/core';

export const storage = secureStorage;

export const storageKeys = {
  session: 'payani.session',
  language: 'payani.language',
  recentSearch: 'payani.recentSearch',
  /** This device's Expo push token, so sign-out can unregister it. */
  pushToken: 'payani.pushToken',
} as const;
