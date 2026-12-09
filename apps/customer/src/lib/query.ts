import { ApiError } from '@payani/api';
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 4xx answer will not change on retry; network and server errors get two more tries.
      retry: (count, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
    mutations: { retry: false },
  },
});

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
};
