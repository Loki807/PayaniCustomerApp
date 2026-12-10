import {
  BookingStatus,
  QuoteStatus,
  TransferDirection,
  TripType,
  VehicleType,
  type HireQuoteResponse,
} from '@payani/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  canTrackLive,
  colomboToUtc,
  earliestPickup,
  hireFormProblem,
  openQuotes,
  toHireRequest,
  type HireForm,
} from '@/lib/hire';

const mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const mockCalls: { method: string; path: string; body: unknown }[] = [];
jest.mock('@/lib/api', () => {
  const { createPayaniApi, memoryTokenStore } = jest.requireActual('@payani/api');
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const quote = (id: string, price: number, operatorName: string) => ({
    id,
    ownerId: `owner-${id}`,
    operatorName,
    vehicleId: `van-${id}`,
    vehicleDescription: 'WP PH-2231 · 9 seats · A/C',
    price,
    currency: 'LKR',
    status: 1,
    validUntil: '2099-01-01T00:00:00Z',
    isFixedPrice: false,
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
        if (path === '/api/booking/payment-options')
          return json(200, {
            cardEnabled: true,
            cashEnabled: true,
            cashLimitPerBooking: 25000,
            currency: 'LKR',
          });
        if (path === '/api/booking/hire-requests/req-1')
          return json(200, {
            id: 'req-1',
            tripType: 4,
            direction: 1,
            airportStopId: 'bia',
            pickupAddress: 'Bandaranaike International Airport',
            dropAddress: 'Galle Face Hotel, Colombo 3',
            pickupAtUtc: '2099-01-02T02:30:00Z',
            passengerCount: 3,
            luggageCount: 4,
            vehicleType: 2,
            needsAirConditioning: true,
            contactName: 'Kavitha',
            contactPhone: '+94770000010',
            status: 2,
            expiresAt: '2099-01-02T01:30:00Z',
            createdAt: '2098-12-30T00:00:00Z',
            quotes: [quote('q2', 11000, 'Lanka Cabs'), quote('q1', 9500, 'Yarl Express')],
          });
        if (path === '/api/booking/hire-requests/req-1/quotes/q1/accept')
          return json(201, {
            id: 'booking-9',
            paymentMethod: (body as { paymentMethod: number }).paymentMethod,
            totalAmount: 9500,
          });
        return json(404, { title: 'Not found' });
      },
    }),
  };
});

// Imported after the mocks.
import HireRequestScreen from '@/app/hire/[requestId]';

const mockRouter = (jest.requireMock('expo-router') as { router: Record<'replace', jest.Mock> }).router;

configure({ asyncUtilTimeout: 5000 });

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

const now = new Date('2026-12-10T04:00:00Z'); // 09:30 in Colombo

function form(overrides: Partial<HireForm> = {}): HireForm {
  return {
    tripType: TripType.AirportTransfer,
    direction: TransferDirection.FromAirport,
    airportStopId: 'bia',
    airportName: 'Bandaranaike International Airport',
    transferRate: null,
    pickupAddress: 'Bandaranaike International Airport',
    dropAddress: 'Galle Face Hotel, Colombo 3',
    isoDate: '2026-12-10',
    hour: 14,
    minute: 0,
    passengerCount: 3,
    luggageCount: 4,
    vehicleType: VehicleType.Van,
    needsAirConditioning: true,
    flightNumber: 'ul 225',
    notes: '',
    contactName: 'Kavitha',
    contactPhone: '077 000 0010',
    ...overrides,
  };
}

describe('hire helpers', () => {
  it('reads the picked time as Sri Lanka time', () => {
    expect(colomboToUtc('2026-12-10', 14, 0)).toBe('2026-12-10T08:30:00.000Z');
  });

  it('starts the time picker two hours ahead, on a quarter hour', () => {
    expect(earliestPickup(now)).toEqual({ isoDate: '2026-12-10', hour: 11, minute: 30 });
    expect(earliestPickup(new Date('2026-12-10T04:01:00Z'))).toEqual({
      isoDate: '2026-12-10',
      hour: 11,
      minute: 45,
    });
  });

  it('checks the form before sending', () => {
    expect(hireFormProblem(form(), now)).toBeNull();
    expect(hireFormProblem(form({ hour: 10 }), now)).toBe('hire.errors.tooSoon');
    expect(hireFormProblem(form({ airportStopId: null }), now)).toBe('hire.errors.airport');
    expect(hireFormProblem(form({ contactPhone: '123' }), now)).toBe('validation.phone');
    expect(hireFormProblem(form({ tripType: TripType.PrivateHire, dropAddress: 'x' }), now)).toBe(
      'hire.errors.drop',
    );
  });

  it('builds the request: fixed rates bring their own vehicle, numbers go international', () => {
    const request = toHireRequest(
      form({
        transferRate: {
          id: 'rate-1',
          airport: { id: 'bia', code: 'BIA', name: 'Airport' },
          destination: 'Colombo',
          ownerId: 'o1',
          operatorName: 'Yarl Express',
          vehicleType: VehicleType.Car,
          hasAirConditioning: false,
          maxPassengers: 3,
          price: 7500,
          currency: 'LKR',
        },
      }),
    );
    expect(request).toMatchObject({
      transferRateId: 'rate-1',
      vehicleType: VehicleType.Car,
      needsAirConditioning: false,
      flightNumber: 'UL 225',
      contactPhone: '+94770000010',
      pickupAtUtc: '2026-12-10T08:30:00.000Z',
    });
    expect(toHireRequest(form({ tripType: TripType.PrivateHire })).transferRateId).toBeNull();
  });

  it('lists quotes that can still be accepted, cheapest first', () => {
    const quote = (id: string, price: number, status: QuoteStatus, validUntil = '2099-01-01T00:00:00Z') =>
      ({ id, price, status, validUntil }) as HireQuoteResponse;
    const list = openQuotes(
      [
        quote('a', 9000, QuoteStatus.Offered),
        quote('b', 8000, QuoteStatus.Withdrawn),
        quote('c', 7000, QuoteStatus.Offered),
        quote('d', 6000, QuoteStatus.Offered, '2000-01-01T00:00:00Z'),
      ],
      now,
    );
    expect(list.map((item) => item.id)).toEqual(['c', 'a']);
  });

  it('offers live tracking around the trip for confirmed bookings only', () => {
    const booking = {
      status: BookingStatus.Confirmed,
      departureUtc: '2026-12-10T04:30:00Z',
      arrivalUtc: '2026-12-10T08:00:00Z',
    };
    expect(canTrackLive(booking, now)).toBe(true);
    expect(canTrackLive(booking, new Date('2026-12-10T02:00:00Z'))).toBe(false);
    expect(canTrackLive({ ...booking, status: BookingStatus.Pending }, now)).toBe(false);
    expect(canTrackLive({ ...booking, arrivalUtc: null }, new Date('2026-12-10T15:00:00Z'))).toBe(true);
  });
});

describe('hire request screen', () => {
  beforeEach(() => {
    mockCalls.length = 0;
    jest.clearAllMocks();
    mockParams.requestId = 'req-1';
  });

  it('shows the quotes cheapest first and pays for the accepted one with PayHere', async () => {
    await render(wrap(<HireRequestScreen />));

    expect(await screen.findByText('Yarl Express')).toBeTruthy();
    const operators = screen.getAllByText(/Yarl Express|Lanka Cabs/).map((node) => node.props.children);
    expect(operators).toEqual(['Yarl Express', 'Lanka Cabs']);

    await fireEvent.press(screen.getByTestId('accept-q1'));

    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/pay/[bookingId]',
        params: { bookingId: 'booking-9' },
      }),
    );
    const accept = mockCalls.find((call) => call.path.endsWith('/quotes/q1/accept'));
    expect(accept?.body).toEqual({ paymentMethod: 1 });
  });
});
