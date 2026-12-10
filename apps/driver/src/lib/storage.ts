import { secureStorage } from '@payani/core';

export const storage = secureStorage;

export const storageKeys = {
  session: 'payani.driver.session',
  language: 'payani.driver.language',
  /** The trip whose GPS is being shared, so a background task started after a restart knows where to send it. */
  trackedTrip: 'payani.driver.trackedTrip',
  /** This device's Expo push token, so sign-out can unregister it. */
  pushToken: 'payani.driver.pushToken',
} as const;
