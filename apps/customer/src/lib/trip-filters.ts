import { VehicleType, type TripSearchResult } from '@payani/api';

import { colomboHour } from './format';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';
export type SortOrder = 'departure' | 'price' | 'duration';

export interface TripFilters {
  times: TimeOfDay[];
  acOnly: boolean;
  vehicleTypes: VehicleType[];
  sort: SortOrder;
}

export const defaultFilters: TripFilters = { times: [], acOnly: false, vehicleTypes: [], sort: 'departure' };

/** 05:00-11:59 morning, 12:00-16:59 afternoon, 17:00-20:59 evening, otherwise night (Sri Lanka time). */
export function timeOfDay(departureUtc: string): TimeOfDay {
  const hour = colomboHour(departureUtc);
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function applyFilters(trips: readonly TripSearchResult[], filters: TripFilters): TripSearchResult[] {
  const filtered = trips.filter(
    (trip) =>
      (filters.times.length === 0 || filters.times.includes(timeOfDay(trip.departureUtc))) &&
      (!filters.acOnly || trip.hasAirConditioning) &&
      (filters.vehicleTypes.length === 0 || filters.vehicleTypes.includes(trip.vehicleType)),
  );

  const byDeparture = (a: TripSearchResult, b: TripSearchResult) =>
    Date.parse(a.departureUtc) - Date.parse(b.departureUtc);
  const compare: Record<SortOrder, (a: TripSearchResult, b: TripSearchResult) => number> = {
    departure: byDeparture,
    price: (a, b) => a.fare + a.bookingFeePerSeat - (b.fare + b.bookingFeePerSeat) || byDeparture(a, b),
    duration: (a, b) => a.durationMinutes - b.durationMinutes || byDeparture(a, b),
  };

  return filtered.sort(compare[filters.sort]);
}

export function activeFilterCount(filters: TripFilters): number {
  return filters.times.length + (filters.acOnly ? 1 : 0) + filters.vehicleTypes.length;
}

export function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}
