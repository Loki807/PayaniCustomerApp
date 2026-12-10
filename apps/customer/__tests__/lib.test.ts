import {
  PayHereMode,
  SeatStatus,
  SeatType,
  TripType,
  VehicleType,
  type SeatLayoutResponse,
  type TripSearchResult,
} from '@payani/api';

import { resolveApiUrl } from '@/lib/config';
import { addDays, colomboHour, formatCountdown, toIsoDate } from '@/lib/format';
import { checkoutHtml, outcomeFor, reachableActionUrl } from '@/lib/payhere';
import { displayPhone, normalizePhone } from '@/lib/phone';
import { buildSeatGrid, stillFree, toggleSeat } from '@/lib/seat-map';
import { activeFilterCount, applyFilters, defaultFilters, timeOfDay } from '@/lib/trip-filters';

describe('phone numbers', () => {
  it.each([
    ['0771234567', '+94771234567'],
    ['771234567', '+94771234567'],
    ['+94 77 123 4567', '+94771234567'],
    ['0094-77-123-4567', '+94771234567'],
    ['+44 7700 900123', '+447700900123'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['', '0112345678', '07712', '+9411234567', 'abc'])('rejects %s', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it('shows Sri Lankan numbers the local way', () => {
    expect(displayPhone('+94771234567')).toBe('077 123 4567');
    expect(displayPhone('+447700900123')).toBe('+447700900123');
  });
});

describe('Sri Lanka dates', () => {
  it('uses the Colombo calendar day, not the phone one', () => {
    // 20:00 UTC on 9 Dec is 01:30 on 10 Dec in Colombo.
    expect(toIsoDate(new Date('2026-12-09T20:00:00Z'))).toBe('2026-12-10');
    expect(colomboHour('2026-12-09T20:00:00Z')).toBe(1);
  });

  it('adds days across month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('formats the hold countdown', () => {
    expect(formatCountdown(600)).toBe('10:00');
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(-3)).toBe('0:00');
  });
});

describe('API address', () => {
  it('prefers EXPO_PUBLIC_API_URL', () => {
    expect(resolveApiUrl('https://api.payani.lk/', '192.168.1.5:8081')).toBe('https://api.payani.lk');
  });

  it('falls back to port 5100 on the computer running Expo', () => {
    expect(resolveApiUrl(undefined, '192.168.1.5:8081')).toBe('http://192.168.1.5:5100');
    expect(resolveApiUrl('', undefined)).toBe('http://localhost:5100');
  });
});

const layout: SeatLayoutResponse = {
  id: 'l1',
  name: 'Van',
  vehicleType: VehicleType.Van,
  rows: 3,
  columns: 3,
  decks: 1,
  seatCount: 4,
  cells: [
    {
      seatNumber: 'D',
      deck: 1,
      row: 1,
      column: 1,
      seatType: SeatType.Driver,
      isWindow: false,
      isBookable: false,
      ladiesOnly: false,
    },
    {
      seatNumber: '1',
      deck: 1,
      row: 1,
      column: 3,
      seatType: SeatType.Standard,
      isWindow: true,
      isBookable: true,
      ladiesOnly: false,
    },
    {
      seatNumber: '2',
      deck: 1,
      row: 2,
      column: 1,
      seatType: SeatType.Standard,
      isWindow: true,
      isBookable: true,
      ladiesOnly: true,
    },
    {
      seatNumber: '3',
      deck: 1,
      row: 2,
      column: 3,
      seatType: SeatType.Standard,
      isWindow: true,
      isBookable: true,
      ladiesOnly: false,
    },
    {
      seatNumber: '4',
      deck: 1,
      row: 3,
      column: 3,
      seatType: SeatType.Standard,
      isWindow: true,
      isBookable: true,
      ladiesOnly: false,
    },
  ],
};
const states = [
  { seatNumber: '1', status: SeatStatus.Available, ladiesOnly: false },
  { seatNumber: '2', status: SeatStatus.Available, ladiesOnly: true },
  { seatNumber: '3', status: SeatStatus.Booked, ladiesOnly: false },
  { seatNumber: '4', status: SeatStatus.Held, ladiesOnly: false },
];

describe('seat map', () => {
  it('lays seats out by row and column with their live state', () => {
    const [deck] = buildSeatGrid(layout, states, ['1']);
    expect(deck!.rows).toHaveLength(3);
    expect(deck!.rows[0]![0]).toEqual({ kind: 'driver' });
    expect(deck!.rows[0]![1]).toEqual({ kind: 'empty' });
    expect(deck!.rows[0]![2]).toMatchObject({ kind: 'seat', seatNumber: '1', state: 'selected' });
    expect(deck!.rows[1]![0]).toMatchObject({ seatNumber: '2', state: 'available', ladiesOnly: true });
    expect(deck!.rows[1]![2]).toMatchObject({ seatNumber: '3', state: 'booked' });
    expect(deck!.rows[2]![2]).toMatchObject({ seatNumber: '4', state: 'held' });
  });

  it('picks free seats up to the limit and lets picked seats go', () => {
    const [deck] = buildSeatGrid(layout, states, []);
    const seat1 = deck!.rows[0]![2]!;
    const seat2 = deck!.rows[1]![0]!;
    const booked = deck!.rows[1]![2]!;

    expect(toggleSeat([], '1', seat1, 2)).toEqual(['1']);
    expect(toggleSeat(['1'], '2', seat2, 1)).toEqual(['1']);
    expect(toggleSeat([], '3', booked, 2)).toEqual([]);
    expect(toggleSeat(['1', '2'], '1', seat1, 2)).toEqual(['2']);
  });

  it('drops picks that someone else took meanwhile', () => {
    expect(stillFree(['1', '3'], states)).toEqual(['1']);
  });
});

function trip(
  id: string,
  departureUtc: string,
  fare: number,
  ac: boolean,
  vehicleType: VehicleType = VehicleType.Bus,
): TripSearchResult {
  return {
    tripId: id,
    routeId: 'r',
    routeName: 'Colombo to Jaffna',
    ownerId: 'o',
    operatorName: 'Yarl Express',
    tripType: TripType.Bus,
    vehicleType,
    hasAirConditioning: ac,
    from: { id: 'cmb', code: 'CMB', name: 'Colombo' },
    to: { id: 'jaf', code: 'JAF', name: 'Jaffna' },
    departureUtc,
    arrivalUtc: departureUtc,
    departureLocal: departureUtc,
    arrivalLocal: departureUtc,
    durationMinutes: 480,
    fare,
    bookingFeePerSeat: 50,
    currency: 'LKR',
    totalSeats: 45,
  };
}

describe('trip filters', () => {
  // 01:00 UTC = 06:30 Colombo (morning); 15:30 UTC = 21:00 Colombo (night).
  const morning = trip('a', '2026-12-10T01:00:00Z', 3200, true);
  const night = trip('b', '2026-12-10T15:30:00Z', 2800, false);
  const van = trip('c', '2026-12-10T08:00:00Z', 4000, true, VehicleType.Van);

  it('groups departures by Sri Lankan time of day', () => {
    expect(timeOfDay(morning.departureUtc)).toBe('morning');
    expect(timeOfDay(night.departureUtc)).toBe('night');
  });

  it('filters by time, A/C and vehicle and sorts by price', () => {
    expect(applyFilters([night, morning, van], defaultFilters).map((item) => item.tripId)).toEqual([
      'a',
      'c',
      'b',
    ]);
    expect(
      applyFilters([night, morning, van], { ...defaultFilters, sort: 'price' }).map((item) => item.tripId),
    ).toEqual(['b', 'a', 'c']);
    expect(
      applyFilters([night, morning, van], {
        ...defaultFilters,
        acOnly: true,
        vehicleTypes: [VehicleType.Bus],
      }),
    ).toEqual([morning]);
    expect(applyFilters([night, morning, van], { ...defaultFilters, times: ['night'] })).toEqual([night]);
    expect(activeFilterCount({ ...defaultFilters, acOnly: true, times: ['morning', 'night'] })).toBe(3);
  });
});

describe('PayHere checkout', () => {
  const fields = {
    merchant_id: '1211149',
    order_id: 'PY-AB12-1',
    return_url: 'http://localhost:4200/booking/b1/done',
    cancel_url: 'http://localhost:4200/booking/b1/payment',
    items: 'Colombo → Jaffna "night" <bus>',
  };

  it('posts every field to the action URL, escaped', () => {
    const html = checkoutHtml('https://sandbox.payhere.lk/pay/checkout', fields, 'Opening');
    expect(html).toContain('action="https://sandbox.payhere.lk/pay/checkout"');
    expect(html).toContain('name="order_id" value="PY-AB12-1"');
    expect(html).toContain('value="Colombo → Jaffna &quot;night&quot; &lt;bus&gt;"');
    expect(html).toContain("document.getElementById('pay').submit()");
  });

  it('sends the simulator to the gateway address the phone can reach', () => {
    expect(
      reachableActionUrl(
        { actionUrl: 'http://localhost:5100/api/payment/simulator/checkout', mode: PayHereMode.Simulator },
        'http://192.168.1.5:5100',
      ),
    ).toBe('http://192.168.1.5:5100/api/payment/simulator/checkout');
    expect(
      reachableActionUrl(
        { actionUrl: 'https://sandbox.payhere.lk/pay/checkout', mode: PayHereMode.Sandbox },
        'http://192.168.1.5:5100',
      ),
    ).toBe('https://sandbox.payhere.lk/pay/checkout');
  });

  it('recognises the return and cancel pages', () => {
    expect(outcomeFor('http://localhost:4200/booking/b1/done?order_id=1', fields)).toBe('returned');
    expect(outcomeFor('http://localhost:4200/booking/b1/payment', fields)).toBe('cancelled');
    expect(outcomeFor('https://sandbox.payhere.lk/pay/checkout', fields)).toBeNull();
  });
});
