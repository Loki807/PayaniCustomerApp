import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/lib/gps', () => ({
  stopTripGps: jest.fn(async () => undefined),
}));

/** The owner application as the fake gateway holds it: none until the form is sent. */
const mockCalls: { method: string; path: string; body: unknown }[] = [];
const mockState: { owner: Record<string, unknown> | null } = { owner: null };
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
        const url = new URL(request.url);
        const body = request.method === 'GET' ? null : await request.json().catch(() => null);
        mockCalls.push({ method: request.method, path: url.pathname, body });
        switch (`${request.method} ${url.pathname}`) {
          case 'GET /api/fleet/owners/me':
            return mockState.owner
              ? json(200, mockState.owner)
              : json(404, { title: 'Not found', code: 'owner.not_found' });
          case 'POST /api/fleet/owners':
            mockState.owner = {
              ...(body as object),
              id: 'owner-1',
              userId: 'user-1',
              status: 1,
              createdAt: '2026-12-10T05:00:00Z',
              missingDocuments: [1],
              bankAccount: null,
            };
            return json(201, mockState.owner);
          case 'GET /api/fleet/documents':
          case 'GET /api/fleet/vehicles':
          case 'GET /api/fleet/drivers':
            return json(200, []);
          case 'GET /api/payment/owner/earnings':
            return json(200, {
              from: url.searchParams.get('from'),
              to: url.searchParams.get('to'),
              bookings: 3,
              fares: 27000,
              commission: 2700,
              refunds: 0,
              cashCollected: 27300,
              paidOut: 0,
              earned: -3000,
              openBalance: -3000,
              currency: 'LKR',
            });
          case 'GET /api/payment/owner/payouts':
            return json(200, {
              items: [
                {
                  id: 'payout-1',
                  ownerId: 'owner-1',
                  hasBankAccount: true,
                  periodStart: '2026-11-30',
                  periodEnd: '2026-12-06',
                  fares: 12000,
                  commission: 1200,
                  refunds: 0,
                  cashCollected: 0,
                  netAmount: 10800,
                  currency: 'LKR',
                  status: 3,
                  paidAt: '2026-12-08T06:00:00Z',
                  bankReference: 'BOC-778812',
                },
              ],
              page: 1,
              pageSize: 20,
              totalCount: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            });
          default:
            return json(404, { title: 'Not found' });
        }
      },
    }),
  };
});

// Imported after the mocks.
import EarningsScreen from '@/app/(tabs)/earnings';
import OnboardingScreen from '@/app/onboarding';
import { useSession } from '@/stores/session';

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
  mockState.owner = null;
  useSession.setState({
    status: 'signedIn',
    user: {
      id: 'user-1',
      phoneNumber: '+94771234567',
      fullName: 'Ravi',
      languageCode: 'en',
      roles: ['Customer'],
    },
  } as never);
});

describe('owner application', () => {
  it('applies as an owner and shows what is still needed', async () => {
    await render(wrap(<OnboardingScreen />));

    expect(await screen.findByText('Run your bus or van with Payani')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('business-name'), 'Yarl Travels');
    await fireEvent.changeText(screen.getByTestId('contact-name'), 'Ravi Kumar');
    await fireEvent.changeText(screen.getByTestId('nic'), '12345');
    await fireEvent.changeText(screen.getByTestId('address'), '12 Hospital Road');
    await fireEvent.changeText(screen.getByTestId('city'), 'Jaffna');
    await fireEvent.press(screen.getByTestId('owner-submit'));

    // A wrong NIC is caught before anything is sent.
    expect(await screen.findByText('Enter a valid NIC number.')).toBeTruthy();
    expect(mockCalls.some((call) => call.method === 'POST')).toBe(false);

    await fireEvent.changeText(screen.getByTestId('nic'), '901234567v');
    await fireEvent.press(screen.getByTestId('owner-submit'));

    await waitFor(() => expect(screen.getByText('Waiting for review')).toBeTruthy());
    const sent = mockCalls.find((call) => call.method === 'POST' && call.path === '/api/fleet/owners');
    expect(sent?.body).toMatchObject({
      ownerType: 1,
      businessName: 'Yarl Travels',
      phoneNumber: '+94771234567',
      nicNumber: '901234567V',
      city: 'Jaffna',
    });
    expect(screen.getByText('0 of 1 required papers sent')).toBeTruthy();
    expect(screen.getAllByText('Not added yet').length).toBeGreaterThan(0);
    expect(await screen.findByText('0 vehicles')).toBeTruthy();
    expect(await screen.findByText('0 drivers')).toBeTruthy();
  });
});

describe('earnings', () => {
  it('shows the share after cash and the weekly payouts', async () => {
    await render(wrap(<EarningsScreen />));

    expect(await screen.findByTestId('earned')).toBeTruthy();
    expect(screen.getByText('You owe Payani now')).toBeTruthy();
    expect(screen.getByText('Rs. 3,000.00')).toBeTruthy();
    expect(await screen.findByText('Paid')).toBeTruthy();

    await fireEvent.press(screen.getByText('Last week'));
    await waitFor(() =>
      expect(mockCalls.filter((call) => call.path === '/api/payment/owner/earnings').length).toBeGreaterThan(
        1,
      ),
    );
  });
});
