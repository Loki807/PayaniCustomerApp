import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

// Location and background tasks have no native module under Jest; the screens only need these calls.
jest.mock('@/lib/gps', () => {
  const { create } = jest.requireActual('zustand');
  return {
    useGps: create(() => ({ tripId: null, mode: null, lastSentAt: null, pending: 0, problem: null })),
    startTripGps: jest.fn(async () => 'foreground'),
    stopTripGps: jest.fn(async () => undefined),
  };
});

/** Every API call of the screens goes through this fake gateway. */
const mockCalls: { method: string; path: string; body: unknown }[] = [];
const mockState = { boarded: false };
jest.mock('@/lib/api', () => {
  const { createPayaniApi, memoryTokenStore } = jest.requireActual('@payani/api');
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const passenger = (status: number) => ({
    passengerId: 'p1',
    bookingId: 'b1',
    bookingReference: 'PYN-7K2Q9D',
    fullName: 'Kavitha Sivam',
    phoneNumber: '+94770000010',
    contactName: 'Kavitha Sivam',
    contactPhone: '+94770000010',
    gender: 1,
    seatNumber: '7',
    fromStopName: 'Colombo',
    toStopName: 'Jaffna',
    pickupPointName: 'Pettah bus stand',
    status,
    paymentMethod: 2,
    paymentState: 3,
    cashDue: 3250,
  });
  return {
    api: createPayaniApi({
      baseUrl: 'http://gateway.test',
      language: () => 'en',
      tokens: memoryTokenStore({
        accessToken: 'token',
        accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(),
        refreshToken: 'refresh',
        refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
      fetch: async (request: Request) => {
        const path = new URL(request.url).pathname;
        const body = request.method === 'GET' ? null : await request.json().catch(() => null);
        mockCalls.push({ method: request.method, path, body });
        if (path === '/api/trip/fleet/trips/trip-1')
          return json(200, {
            trip: {
              id: 'trip-1',
              routeId: 'r1',
              routeName: 'Colombo to Jaffna (A9)',
              ownerId: 'o1',
              operatorName: 'Yarl Express',
              vehicleId: 'v1',
              vehicleRegistration: 'NP ND-4521',
              tripType: 1,
              status: 3,
              serviceDate: '2026-12-10',
              departureUtc: '2026-12-10T15:30:00Z',
              departureLocal: '2026-12-10T21:00:00',
              arrivalUtc: '2026-12-10T23:30:00Z',
              seatPrice: 3200,
              totalSeats: 45,
              hasAirConditioning: true,
            },
            detail: {
              stops: [
                { stop: { id: 's1', code: 'CMB', name: 'Colombo' } },
                { stop: { id: 's2', code: 'JAF', name: 'Jaffna' } },
              ],
            },
          });
        if (path === '/api/booking/fleet/trips/trip-1/passengers')
          return json(200, {
            tripId: 'trip-1',
            passengers: 1,
            boarded: mockState.boarded ? 1 : 0,
            waiting: mockState.boarded ? 0 : 1,
            noShow: 0,
            cashToCollect: 3250,
            currency: 'LKR',
            items: [passenger(mockState.boarded ? 2 : 1)],
          });
        if (path === '/api/booking/fleet/passengers/p1/board') {
          mockState.boarded = true;
          return json(200, passenger(2));
        }
        if (path === '/api/booking/fleet/hire-requests')
          return json(200, [
            {
              id: 'req-1',
              tripType: 4,
              direction: 1,
              airportStopId: 'cmb-airport',
              pickupAddress: 'Bandaranaike International Airport',
              dropAddress: 'Galle Face Hotel, Colombo 3',
              pickupAtUtc: '2026-12-12T02:30:00Z',
              passengerCount: 3,
              luggageCount: 4,
              vehicleType: 2,
              needsAirConditioning: true,
              expiresAt: '2026-12-12T01:30:00Z',
              quoteCount: 0,
            },
          ]);
        if (path === '/api/trip/owner/fleet')
          return json(200, {
            ownerId: 'o1',
            businessName: 'Yarl Express',
            isActive: true,
            drivers: [],
            vehicles: [
              {
                vehicleId: 'van-1',
                registrationNumber: 'WP PH-2231',
                vehicleType: 2,
                seatCount: 9,
                hasAirConditioning: true,
                isActive: true,
              },
            ],
          });
        if (path === '/api/booking/fleet/hire-requests/req-1/quotes')
          return json(200, {
            id: 'q1',
            ownerId: 'o1',
            operatorName: 'Yarl Express',
            price: 9500,
            currency: 'LKR',
            status: 1,
            validUntil: '2026-12-11T12:00:00Z',
            isFixedPrice: false,
          });
        return json(404, { title: 'Not found' });
      },
    }),
  };
});

// Imported after the mocks.
import RequestScreen from '@/app/request/[requestId]';
import TripScreen from '@/app/trip/[tripId]';

function wrap(children: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

configure({ asyncUtilTimeout: 5000 });

beforeEach(() => {
  mockCalls.length = 0;
  mockState.boarded = false;
  for (const key of Object.keys(mockParams)) delete mockParams[key];
});

describe('trip screen', () => {
  it('lists passengers with cash to collect and boards one by hand', async () => {
    mockParams.tripId = 'trip-1';
    await render(wrap(<TripScreen />));

    expect(await screen.findByText('Kavitha Sivam')).toBeTruthy();
    expect(screen.getByText('Collect Rs. 3,250.00 in cash')).toBeTruthy();
    expect(screen.getByTestId('scan')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('board-p1'));

    await waitFor(() =>
      expect(
        mockCalls.some(
          (call) => call.method === 'POST' && call.path === '/api/booking/fleet/passengers/p1/board',
        ),
      ).toBe(true),
    );
    await waitFor(() => expect(screen.queryByTestId('board-p1')).toBeNull());
  });
});

describe('quote screen', () => {
  it('sends a price with the owner vehicle that fits', async () => {
    mockParams.requestId = 'req-1';
    await render(wrap(<RequestScreen />));

    expect(await screen.findByText('WP PH-2231')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('price'), '9,500');
    await fireEvent.press(screen.getByTestId('send-quote'));

    await waitFor(() => {
      const call = mockCalls.find((item) => item.path === '/api/booking/fleet/hire-requests/req-1/quotes');
      expect(call?.body).toEqual({ vehicleId: 'van-1', price: 9500, validHours: 6, message: null });
    });
  });

  it('refuses a price that is not a number', async () => {
    mockParams.requestId = 'req-1';
    await render(wrap(<RequestScreen />));

    await screen.findByText('WP PH-2231');
    await fireEvent.changeText(screen.getByTestId('price'), 'ten thousand');
    await fireEvent.press(screen.getByTestId('send-quote'));

    expect(await screen.findByTestId('quote-error')).toBeTruthy();
    expect(mockCalls.some((item) => item.path.endsWith('/quotes'))).toBe(false);
  });
});
