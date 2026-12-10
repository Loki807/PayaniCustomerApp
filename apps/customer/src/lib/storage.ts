import { secureStorage } from '@payani/core';

export const storage = secureStorage;

export const storageKeys = {
  session: 'payani.session',
  language: 'payani.language',
  recentSearch: 'payani.recentSearch',
} as const;
