import { ApiError, unwrap, type OwnerResponse } from '@payani/api';

import { api } from './api';

/** My owner application, or null when this account has not applied (the Fleet Service answers 404). */
export async function fetchMyOwner(): Promise<OwnerResponse | null> {
  try {
    return await unwrap(api.fleet.GET('/api/fleet/owners/me'));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}
