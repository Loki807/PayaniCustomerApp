/**
 * The customer booking flow against a running backend, through the gateway, with the same client the app uses.
 * Runs only when PAYANI_API_URL is set (for example http://localhost:5100) and Payment Service is in Simulator
 * mode (Development). Uses the demo customer +94770000010 and the development code 123456.
 *
 *   PAYANI_API_URL=http://localhost:5100 pnpm --filter @payani/api test:live
 */
import {
  BookingStatus,
  MyBookingsScope,
  PassengerGender,
  PaymentMethod,
  PaymentState,
  SeatStatus,
  TripType,
  createPayaniApi,
  memoryTokenStore,
  toTokens,
  unwrap,
} from '../index';

const baseUrl = process.env.PAYANI_API_URL;
const live = baseUrl ? describe : describe.skip;

function colomboDate(daysAhead: number): string {
  return new Date(Date.now() + 330 * 60_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

async function until<T>(read: () => Promise<T>, done: (value: T) => boolean, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

live('customer booking flow (live backend)', () => {
  jest.setTimeout(90_000);
  const tokens = memoryTokenStore();
  const api = createPayaniApi({ baseUrl: baseUrl ?? '', tokens, language: () => 'ta' });

  it('signs in, books two seats, pays in the simulator, cancels with a refund', async () => {
    // Sign in with the phone code.
    const challenge = await unwrap(
      api.identity.POST('/api/identity/auth/otp/request', {
        body: { phoneNumber: '+94770000010', languageCode: 'ta' },
      }),
    );
    const auth = await unwrap(
      api.identity.POST('/api/identity/auth/otp/verify', {
        body: {
          challengeId: challenge.challengeId,
          code: '123456',
          languageCode: 'ta',
          deviceName: 'live test',
        },
      }),
    );
    tokens.set(toTokens(auth));

    // Search Colombo to Jaffna on the first day that has a bus with two free seats.
    const stops = await unwrap(api.trip.GET('/api/trip/stops', { params: { query: { lang: 'ta' } } }));
    const colombo = stops.find((stop) => stop.code === 'CMB')!;
    const jaffna = stops.find((stop) => stop.code === 'JAF')!;
    expect(colombo.name).toBe('கொழும்பு');

    let picked: { tripId: string; seats: string[] } | null = null;
    for (let day = 1; day <= 7 && !picked; day++) {
      const trips = await unwrap(
        api.trip.GET('/api/trip/search', {
          params: {
            query: {
              fromStopId: colombo.id,
              toStopId: jaffna.id,
              date: colomboDate(day),
              tripType: TripType.Bus,
            },
          },
        }),
      );
      for (const trip of trips) {
        const map = await unwrap(
          api.booking.GET('/api/booking/trips/{tripId}/seats', {
            params: { path: { tripId: trip.tripId }, query: { fromStopId: colombo.id, toStopId: jaffna.id } },
          }),
        );
        const free = map.seats
          .filter((seat) => seat.status === SeatStatus.Available && !seat.ladiesOnly)
          .map((seat) => seat.seatNumber);
        if (free.length >= 2) {
          picked = { tripId: trip.tripId, seats: free.slice(0, 2) };
          break;
        }
      }
    }
    expect(picked).not.toBeNull();
    const { tripId, seats } = picked!;

    const quote = await unwrap(
      api.trip.GET('/api/trip/trips/{tripId}/quote', {
        params: { path: { tripId }, query: { fromStopId: colombo.id, toStopId: jaffna.id } },
      }),
    );
    const detail = await unwrap(api.trip.GET('/api/trip/trips/{tripId}', { params: { path: { tripId } } }));
    expect(detail.seatLayout.cells.length).toBeGreaterThan(0);

    // Hold, then book with card payment.
    const hold = await unwrap(
      api.booking.POST('/api/booking/holds', {
        body: { tripId, fromStopId: colombo.id, toStopId: jaffna.id, seatNumbers: seats },
      }),
    );
    expect(hold.secondsLeft).toBeGreaterThan(500);
    const options = await unwrap(api.booking.GET('/api/booking/payment-options'));
    expect(options.cardEnabled).toBe(true);

    const booking = await unwrap(
      api.booking.POST('/api/booking/bookings', {
        body: {
          holdId: hold.holdId,
          passengers: [
            {
              fullName: 'Anu Selvan',
              phoneNumber: '+94771112230',
              gender: PassengerGender.Female,
              seatNumber: seats[0]!,
              identityNumber: null,
            },
            {
              fullName: 'Kala Selvan',
              phoneNumber: '+94771112231',
              gender: PassengerGender.Female,
              seatNumber: seats[1]!,
              identityNumber: null,
            },
          ],
          contact: { name: 'Ravi Selvan', phone: '+447700900123', email: null, isForSomeoneElse: true },
          paymentMethod: PaymentMethod.PayHere,
          pickupPointId: quote.from.points[0]?.id ?? null,
          dropPointId: null,
          promoCode: null,
        },
      }),
    );
    expect(booking.status).toBe(BookingStatus.Pending);

    // Pay in the simulator the way the app's WebView does: post the fields, then press "Pay now".
    // Payment Service hears about the booking from an event, so the first try can come too early (the app retries too).
    const startCheckout = () =>
      unwrap(api.payment.POST('/api/payment/checkout', { body: { bookingId: booking.id } }));
    const checkout = await until(
      () =>
        startCheckout().catch((error: { code?: string }) => {
          if (error.code === 'payment.booking_not_found') return null;
          throw error;
        }),
      (value) => value !== null,
    ).then((value) => value ?? startCheckout());
    const page = await fetch(checkout.actionUrl.replace(/^https?:\/\/[^/]+/, baseUrl!), {
      method: 'POST',
      body: new URLSearchParams(checkout.fields),
    });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Pay now');
    const complete = await fetch(
      checkout.actionUrl.replace(/^https?:\/\/[^/]+/, baseUrl!).replace(/checkout$/, 'complete'),
      {
        method: 'POST',
        body: new URLSearchParams({ order_id: checkout.fields['order_id']!, outcome: 'paid' }),
        redirect: 'manual',
      },
    );
    expect(complete.headers.get('location')).toBe(checkout.fields['return_url']);

    // The booking confirms with a QR ticket per passenger.
    const confirmed = await until(
      () =>
        unwrap(
          api.booking.GET('/api/booking/bookings/{bookingId}', {
            params: { path: { bookingId: booking.id } },
          }),
        ),
      (value) => value.status === BookingStatus.Confirmed,
    );
    expect(confirmed.status).toBe(BookingStatus.Confirmed);
    expect(confirmed.paymentState).toBe(PaymentState.Paid);
    expect(
      confirmed.passengers.every((passenger) => passenger.ticket && passenger.ticket.qrPayload.length > 0),
    ).toBe(true);
    expect(confirmed.canReview).toBe(false);

    const upcoming = await unwrap(
      api.booking.GET('/api/booking/bookings', {
        params: { query: { scope: MyBookingsScope.Upcoming, pageSize: 50 } },
      }),
    );
    expect(upcoming.items.some((item) => item.id === booking.id)).toBe(true);

    // Cancel by the policy shown at booking time.
    const refundQuote = await unwrap(
      api.booking.GET('/api/booking/bookings/{bookingId}/cancellation-quote', {
        params: { path: { bookingId: booking.id } },
      }),
    );
    expect(refundQuote.canCancel).toBe(true);
    const cancelled = await unwrap(
      api.booking.POST('/api/booking/bookings/{bookingId}/cancel', {
        params: { path: { bookingId: booking.id } },
        body: { reason: 'My plans changed' },
      }),
    );
    expect(cancelled.status).toBe(BookingStatus.Cancelled);
    expect(cancelled.refundAmount).toBe(refundQuote.refundAmount);

    // Rating before travelling is refused with a code the app translates.
    await expect(
      unwrap(
        api.booking.POST('/api/booking/bookings/{bookingId}/review', {
          params: { path: { bookingId: booking.id } },
          body: { rating: 5, comment: null },
        }),
      ),
    ).rejects.toMatchObject({
      code: 'review.not_yet',
    });
  });
});
