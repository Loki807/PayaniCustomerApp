import type { PushData, PushOptions } from '@payani/core';
import type { Href } from 'expo-router';

import { api } from './api';
import { storage, storageKeys } from './storage';

export const pushOptions: PushOptions = {
  api,
  storage,
  storageKey: storageKeys.pushToken,
  appName: 'customer',
};

/** Where a tapped push leads: the booking, the live map of a started trip or the hire request with a new quote. */
export function pushTarget(data: PushData): Href | null {
  switch (data.type) {
    case 'booking':
      return data.bookingId
        ? { pathname: '/booking/[bookingId]', params: { bookingId: data.bookingId } }
        : null;
    case 'trip-started':
      return data.tripId ? { pathname: '/live/[tripId]', params: { tripId: data.tripId } } : null;
    case 'hire-quote':
      return data.requestId ? { pathname: '/hire/[requestId]', params: { requestId: data.requestId } } : null;
    default:
      return null;
  }
}
