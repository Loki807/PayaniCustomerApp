import {
  PassengerGender,
  PassengerStatus,
  PaymentMethod,
  PaymentState,
  VehicleType,
  type ManifestPassenger,
  type OwnerVehicleResponse,
  type PositionFix,
} from '@payani/api';

import { parsePrice, quotableVehicles } from '@/lib/hire';
import { cashRowIds, matchesSearch, sortPassengers } from '@/lib/manifest';
import { maxBatch, maxQueued, PositionQueue, toFixes } from '@/lib/positions';
import { canUseDriverApp, isOwner } from '@/lib/roles';

describe('toFixes', () => {
  it('converts m/s to km/h and drops missing heading and speed', () => {
    const [fix] = toFixes([
      {
        timestamp: Date.parse('2026-12-10T05:00:00Z'),
        coords: {
          latitude: 6.9271234567,
          longitude: 79.8612345678,
          accuracy: 8.25,
          speed: 12.5,
          heading: -1,
        },
      },
    ]);

    expect(fix).toEqual({
      latitude: 6.927123,
      longitude: 79.861235,
      speedKmh: 45,
      heading: null,
      accuracyMeters: 8.3,
      recordedAtUtc: '2026-12-10T05:00:00.000Z',
    });
  });

  it('skips readings without coordinates', () => {
    expect(
      toFixes([
        {
          timestamp: 0,
          coords: { latitude: NaN, longitude: 80, accuracy: null, speed: null, heading: null },
        },
      ]),
    ).toHaveLength(0);
  });
});

describe('PositionQueue', () => {
  const fix = (second: number): PositionFix => ({
    latitude: 7,
    longitude: 80,
    recordedAtUtc: new Date(Date.UTC(2026, 11, 10, 5, 0, second)).toISOString(),
  });

  it('hands out the oldest fixes first, in batches the API takes', () => {
    const queue = new PositionQueue();
    queue.add(Array.from({ length: maxBatch + 5 }, (_, index) => fix(index % 60)));
    queue.add([fix(0)]);

    const batch = queue.peek();
    expect(batch).toHaveLength(maxBatch);
    expect(batch[0]!.recordedAtUtc <= batch[batch.length - 1]!.recordedAtUtc).toBe(true);
    queue.remove(batch.length);
    expect(queue.size).toBe(6);
  });

  it('drops the oldest fixes when too many wait offline', () => {
    const queue = new PositionQueue();
    queue.add(Array.from({ length: maxQueued + 10 }, () => fix(1)));
    expect(queue.size).toBe(maxQueued);
  });
});

function passenger(overrides: Partial<ManifestPassenger>): ManifestPassenger {
  return {
    passengerId: 'p',
    bookingId: 'b',
    bookingReference: 'PYN-ABC123',
    fullName: 'Kumar',
    phoneNumber: '+94770000010',
    contactName: 'Kumar',
    contactPhone: '+94770000010',
    gender: PassengerGender.Male,
    status: PassengerStatus.Booked,
    paymentMethod: PaymentMethod.PayHere,
    paymentState: PaymentState.Paid,
    cashDue: 0,
    ...overrides,
  };
}

describe('passenger list', () => {
  it('puts waiting passengers first, then by pickup point and seat', () => {
    const sorted = sortPassengers([
      passenger({ passengerId: 'on', status: PassengerStatus.Boarded, seatNumber: '1' }),
      passenger({ passengerId: 's10', seatNumber: '10', pickupPointName: 'Pettah' }),
      passenger({ passengerId: 's2', seatNumber: '2', pickupPointName: 'Pettah' }),
      passenger({ passengerId: 'no', status: PassengerStatus.NoShow }),
    ]);
    expect(sorted.map((item) => item.passengerId)).toEqual(['s2', 's10', 'no', 'on']);
  });

  it('finds passengers by name, reference, seat or phone', () => {
    const item = passenger({ fullName: 'Nimal Perera', seatNumber: '12' });
    expect(matchesSearch(item, 'nimal')).toBe(true);
    expect(matchesSearch(item, 'pyn-abc')).toBe(true);
    expect(matchesSearch(item, '0000010')).toBe(true);
    expect(matchesSearch(item, 'kamal')).toBe(false);
  });

  it('shows one cash button per booking', () => {
    const rows = cashRowIds([
      passenger({ passengerId: 'a', bookingId: 'cash', paymentState: PaymentState.CashDue }),
      passenger({ passengerId: 'b', bookingId: 'cash', paymentState: PaymentState.CashDue }),
      passenger({ passengerId: 'c', bookingId: 'paid' }),
    ]);
    expect([...rows]).toEqual(['a']);
  });
});

describe('hire quotes', () => {
  const vehicle = (overrides: Partial<OwnerVehicleResponse>): OwnerVehicleResponse => ({
    vehicleId: 'v',
    registrationNumber: 'WP KA-1234',
    vehicleType: VehicleType.Van,
    seatCount: 14,
    hasAirConditioning: true,
    isActive: true,
    ...overrides,
  });

  it('offers active vehicles with enough seats, the asked type first', () => {
    const list = quotableVehicles(
      [
        vehicle({ vehicleId: 'bus', vehicleType: VehicleType.Bus, seatCount: 40 }),
        vehicle({ vehicleId: 'van' }),
        vehicle({ vehicleId: 'small', seatCount: 3 }),
        vehicle({ vehicleId: 'off', isActive: false }),
      ],
      { passengerCount: 6, vehicleType: VehicleType.Van, needsAirConditioning: true },
    );
    expect(list.map((item) => item.vehicleId)).toEqual(['van', 'bus']);
  });

  it('reads rupee amounts', () => {
    expect(parsePrice('12,500')).toBe(12500);
    expect(parsePrice('9800.50')).toBe(9800.5);
    expect(parsePrice('0')).toBeNull();
    expect(parsePrice('12k')).toBeNull();
  });
});

describe('roles', () => {
  const user = (roles: string[], ownerId: string | null) => ({
    id: 'u',
    phoneNumber: '+94770000020',
    languageCode: 'en',
    roles,
    ownerId,
  });

  it('lets in owners and drivers that belong to an owner', () => {
    expect(canUseDriverApp(user(['Owner'], 'o1'))).toBe(true);
    expect(canUseDriverApp(user(['Driver'], 'o1'))).toBe(true);
    expect(canUseDriverApp(user(['Customer'], null))).toBe(false);
    expect(canUseDriverApp(user(['Driver'], null))).toBe(false);
    expect(isOwner(user(['Driver'], 'o1'))).toBe(false);
  });
});
