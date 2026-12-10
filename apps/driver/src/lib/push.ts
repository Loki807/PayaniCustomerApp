import type { PushOptions } from '@payani/core';

import { api } from './api';
import { storage, storageKeys } from './storage';

/**
 * The driver app registers its push token as "driver", so messages for drivers and owners (admin campaigns) reach
 * this app and never the customer app on the same phone.
 */
export const pushOptions: PushOptions = {
  api,
  storage,
  storageKey: storageKeys.pushToken,
  appName: 'driver',
};
