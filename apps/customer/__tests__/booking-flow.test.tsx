import {
  PassengerGender,
  PaymentMethod,
  TripType,
  VehicleType,
  type HoldResponse,
  type TripSegmentQuote,
} from '@payani/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SeatMap } from '@/components/SeatMap';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
  useNavigation: () => ({ addListener: () => () => undefined }),
  useLocalSearchParams: () => ({}),
}));

/** Every API call of the screen goes through this fake gateway. */
const mockCalls: { method: string; path: string; body: unknown }[] = [];
jest.mock('@/lib/api', () => {
  const { createPayaniApi, memoryTokenStore } = jest.requireActual('@payani/api');
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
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
        if (path === '/api/identity/me/passengers') return json(200, []);
        if (path === '/api/booking/bookings')
          return json(201, {
            id: 'booking-1',
            paymentMethod: (body as { paymentMethod: number }).paymentMethod,
            totalAmount: 6500,
          });
        return json(404, { title: 'Not found' });
      },
    }),
  };
});

// Imported after the mocks.
import CheckoutScreen from '@/app/checkout';
import { useCheckout } from '@/stores/checkout';
import { useSession } from '@/stores/session';

const mockRouter = (
  jest.requireMock('expo-router') as { router: Record<'back' | 'push' | 'replace' | 'navigate', jest.Mock> }
).router;

const quote: TripSegmentQuote = {
  tripId: 'trip-1',
  routeId: 'route-1',
  routeName: 'Colombo to Jaffna (A9)',
  ownerId: 'owner-1',
  operatorName: 'Yarl Express',
  tripType: TripType.Bus,
  vehicleType: VehicleType.Bus,
  isBookable: true,
  from: {
    stopId: 'cmb',
    code: 'CMB',
    name: 'Colombo',
    points: [{ id: 'pettah', name: 'Pettah bus stand', landmark: 'Near the clock tower' }],
  },
  to: { stopId: 'jaf', code: 'JAF', name: 'Jaffna', points: [] },
  tripDepartureUtc: '2026-12-20T15:30:00Z',
  departureUtc: '2026-12-20T15:30:00Z',
  arrivalUtc: '2026-12-20T23:30:00Z',
  fare: 3200,
  bookingFeePerSeat: 50,
  currency: 'LKR',
  totalSeats: 45,
  seats: [
    { seatNumber: '3', ladiesOnly: false },
    { seatNumber: '4', ladiesOnly: true },
  ],
  refundRules: [{ minHoursBeforeDeparture: 24, refundPercent: 90 }],
};

const hold: HoldResponse = {
  holdId: 'hold-1',
  tripId: 'trip-1',
  seatNumbers: ['3', '4'],
  expiresAtUtc: '2026-12-20T10:10:00Z',
  secondsLeft: 600,
  price: {
    fromStopName: 'Colombo',
    toStopName: 'Jaffna',
    departureUtc: '2026-12-20T15:30:00Z',
    departureLocal: '2026-12-20T21:00:00+05:30',
    farePerSeat: 3200,
    bookingFeePerSeat: 50,
    seatSubtotal: 6400,
    bookingFee: 100,
    total: 6500,
    currency: 'LKR',
  },
};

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

beforeEach(() => {
  mockCalls.length = 0;
  jest.clearAllMocks();
  useSession.getState().signIn({
    accessToken: 'token',
    accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(),
    refreshToken: 'refresh',
    refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    isNewUser: false,
    user: {
      id: 'u1',
      phoneNumber: '+94771112230',
      fullName: 'Anu Selvan',
      email: null,
      languageCode: 'en',
      roles: ['Customer'],
    },
  });
  useCheckout.getState().start(hold, quote);
});

// A loaded CI machine can take more than the default second to settle a screen.
configure({ asyncUtilTimeout: 5000 });

describe('checkout', () => {
  it('books the held seats with the passengers, pickup point and card payment, then opens PayHere', async () => {
    await render(wrap(<CheckoutScreen />));

    expect(await screen.findByText(/^Seats held for (10:00|9:5\d)$/)).toBeTruthy();
    expect(screen.getByTestId('passenger-0-name').props.value).toBe('Anu Selvan');
    await fireEvent.changeText(screen.getByTestId('passenger-1-name'), 'Kala Selvan');
    await fireEvent.changeText(screen.getByTestId('passenger-1-phone'), '077 111 2231');
    await fireEvent.press(screen.getByLabelText('Pettah bus stand, Near the clock tower'));
    await screen.findByText('Cash to the driver');

    await fireEvent.press(screen.getByTestId('book'));

    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/pay/[bookingId]',
        params: { bookingId: 'booking-1' },
      }),
    );
    const booking = mockCalls.find((call) => call.method === 'POST' && call.path === '/api/booking/bookings');
    expect(booking?.body).toEqual({
      holdId: 'hold-1',
      passengers: [
        {
          fullName: 'Anu Selvan',
          phoneNumber: '+94771112230',
          gender: PassengerGender.Unspecified,
          seatNumber: '3',
          identityNumber: null,
        },
        {
          fullName: 'Kala Selvan',
          phoneNumber: '+94771112231',
          gender: PassengerGender.Female,
          seatNumber: '4',
          identityNumber: null,
        },
      ],
      contact: { name: 'Anu Selvan', phone: '+94771112230', email: null, isForSomeoneElse: false },
      paymentMethod: PaymentMethod.PayHere,
      pickupPointId: 'pettah',
      dropPointId: null,
      promoCode: null,
    });
    expect(useCheckout.getState().active).toBeNull();
  });

  it('confirms a cash booking straight away', async () => {
    await render(wrap(<CheckoutScreen />));
    await fireEvent.changeText(screen.getByTestId('passenger-1-name'), 'Kala Selvan');
    await fireEvent.changeText(screen.getByTestId('passenger-1-phone'), '0771112231');
    await fireEvent.press(await screen.findByText('Cash to the driver'));

    await fireEvent.press(screen.getByTestId('book'));

    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/booking/[bookingId]',
        params: { bookingId: 'booking-1', fresh: '1' },
      }),
    );
  });

  it('stops a man taking a ladies-only seat before anything is sent', async () => {
    await render(wrap(<CheckoutScreen />));
    await fireEvent.changeText(screen.getByTestId('passenger-1-name'), 'Siva Kumar');
    await fireEvent.changeText(screen.getByTestId('passenger-1-phone'), '0771112231');
    await fireEvent.press(screen.getAllByLabelText('Male')[1]!);

    await fireEvent.press(screen.getByTestId('book'));

    expect(await screen.findByText('This seat is for ladies only.')).toBeTruthy();
    expect(screen.getByText('Please check the fields marked in red.')).toBeTruthy();
    expect(mockCalls.some((call) => call.path === '/api/booking/bookings')).toBe(false);
  });
});

describe('seat map', () => {
  it('lets the customer pick free seats but not booked ones', async () => {
    const onToggle = jest.fn();
    await render(
      <SeatMap
        layout={{
          id: 'l',
          name: 'Bus',
          vehicleType: VehicleType.Bus,
          rows: 1,
          columns: 2,
          decks: 1,
          seatCount: 2,
          cells: [
            {
              seatNumber: '1',
              deck: 1,
              row: 1,
              column: 1,
              seatType: 1,
              isWindow: true,
              isBookable: true,
              ladiesOnly: false,
            },
            {
              seatNumber: '2',
              deck: 1,
              row: 1,
              column: 2,
              seatType: 1,
              isWindow: true,
              isBookable: true,
              ladiesOnly: false,
            },
          ],
        }}
        states={[
          { seatNumber: '1', status: 1, ladiesOnly: false },
          { seatNumber: '2', status: 3, ladiesOnly: false },
        ]}
        selected={[]}
        onToggle={onToggle}
      />,
    );

    await fireEvent.press(screen.getByLabelText('Seat 1, Free'));
    await fireEvent.press(screen.getByLabelText('Seat 2, Booked'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('1', expect.objectContaining({ state: 'available' }));
  });
});
