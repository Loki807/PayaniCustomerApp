import { createQueryClient } from '@payani/core';

export const queryClient = createQueryClient();

export const queryKeys = {
  trips: (date: string) => ['fleet-trips', date] as const,
  trip: (tripId: string, language: string) => ['fleet-trip', tripId, language] as const,
  manifest: (tripId: string) => ['manifest', tripId] as const,
  jobs: ['hire-jobs'] as const,
  requests: ['hire-requests'] as const,
  fleet: ['owner-fleet'] as const,
  myOwner: ['my-owner'] as const,
  vehicles: ['my-vehicles'] as const,
  drivers: ['my-drivers'] as const,
  documents: (subject: number, subjectId: string) => ['my-documents', subject, subjectId] as const,
  schedules: ['owner-schedules'] as const,
  schedule: (scheduleId: string) => ['owner-schedule', scheduleId] as const,
  scheduleTrips: (scheduleId: string) => ['owner-schedule-trips', scheduleId] as const,
  routes: ['routes'] as const,
  seatLayouts: ['owner-seat-layouts'] as const,
  earnings: (from: string, to: string) => ['owner-earnings', from, to] as const,
  payouts: ['owner-payouts'] as const,
  payout: (payoutId: string) => ['owner-payout', payoutId] as const,
};
