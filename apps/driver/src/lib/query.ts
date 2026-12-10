import { createQueryClient } from '@payani/core';

export const queryClient = createQueryClient();

export const queryKeys = {
  trips: (date: string) => ['fleet-trips', date] as const,
  trip: (tripId: string, language: string) => ['fleet-trip', tripId, language] as const,
  manifest: (tripId: string) => ['manifest', tripId] as const,
  jobs: ['hire-jobs'] as const,
  requests: ['hire-requests'] as const,
  fleet: ['owner-fleet'] as const,
};
