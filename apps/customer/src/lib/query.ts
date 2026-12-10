import { createQueryClient } from '@payani/core';

export const queryClient = createQueryClient();

export const queryKeys = {
  profile: ['profile'] as const,
  passengers: ['passengers'] as const,
  stops: (search: string, language: string) => ['stops', search, language] as const,
  search: (from: string, to: string, date: string, tripType: number, language: string) =>
    ['search', from, to, date, tripType, language] as const,
  trip: (tripId: string, language: string) => ['trip', tripId, language] as const,
  quote: (tripId: string, from: string, to: string, language: string) =>
    ['quote', tripId, from, to, language] as const,
  seats: (tripId: string, from: string, to: string) => ['seats', tripId, from, to] as const,
  paymentOptions: ['payment-options'] as const,
  bookings: (scope: number) => ['bookings', scope] as const,
  booking: (bookingId: string) => ['booking', bookingId] as const,
  cancellationQuote: (bookingId: string) => ['booking', bookingId, 'cancellation-quote'] as const,
  airports: (language: string) => ['airports', language] as const,
  transfers: (airportStopId: string, passengers: number, language: string) =>
    ['transfers', airportStopId, passengers, language] as const,
  hireRequests: ['hire-requests'] as const,
  hireRequest: (requestId: string) => ['hire-requests', requestId] as const,
  live: (tripId: string) => ['live', tripId] as const,
};
