import { DaysOfWeek, TripType, VehicleType } from '@payani/api';
import type { TFunction } from 'i18next';

import { isIsoDate } from './owner';

/** Monday first, as Sri Lankan timetables are printed. */
export const weekDays = [
  DaysOfWeek.Monday,
  DaysOfWeek.Tuesday,
  DaysOfWeek.Wednesday,
  DaysOfWeek.Thursday,
  DaysOfWeek.Friday,
  DaysOfWeek.Saturday,
  DaysOfWeek.Sunday,
] as const;

const dayKeys: Record<(typeof weekDays)[number], string> = {
  [DaysOfWeek.Monday]: 'mon',
  [DaysOfWeek.Tuesday]: 'tue',
  [DaysOfWeek.Wednesday]: 'wed',
  [DaysOfWeek.Thursday]: 'thu',
  [DaysOfWeek.Friday]: 'fri',
  [DaysOfWeek.Saturday]: 'sat',
  [DaysOfWeek.Sunday]: 'sun',
};

export function hasDay(days: number, day: (typeof weekDays)[number]): boolean {
  return (days & day) === day;
}

export function toggleDay(days: number, day: (typeof weekDays)[number]): number {
  return days ^ day;
}

export function dayLabel(day: (typeof weekDays)[number], t: TFunction): string {
  return t(`driver.days.${dayKeys[day]}`);
}

/** "Daily", "Weekdays", "Weekend" or "Mon, Wed, Fri". */
export function daysLabel(days: number, t: TFunction): string {
  if (days === DaysOfWeek.Daily) {
    return t('driver.days.daily');
  }
  if (days === DaysOfWeek.Weekdays) {
    return t('driver.days.weekdays');
  }
  if (days === DaysOfWeek.Weekend) {
    return t('driver.days.weekend');
  }
  return weekDays
    .filter((day) => hasDay(days, day))
    .map((day) => dayLabel(day, t))
    .join(', ');
}

/** "06:30" from what the API sends ("06:30:00"). */
export function shortTime(time: string): string {
  return time.slice(0, 5);
}

/** "6:30", "06:30" or "0630" to "06:30:00", or null when it is not a time of day. */
export function parseTime(input: string): string | null {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(input.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    return null;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`;
}

/** "8h 15m" (or "8:15") typed as hours and minutes to whole minutes, or null. */
export function parseDuration(hours: string, minutes: string): number | null {
  const h = hours.trim() === '' ? 0 : Number(hours);
  const m = minutes.trim() === '' ? 0 : Number(minutes);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59) {
    return null;
  }
  const total = h * 60 + m;
  return total >= 15 && total <= 24 * 60 ? total : null;
}

/** Schedules are for buses and shared vans: the vehicle decides which. Cars only take hires and transfers. */
export function tripTypeForVehicle(vehicleType: VehicleType): TripType | null {
  if (vehicleType === VehicleType.Bus) {
    return TripType.Bus;
  }
  return vehicleType === VehicleType.Van ? TripType.SharedVan : null;
}

export interface ScheduleFormValues {
  routeId: string | null;
  vehicleId: string | null;
  seatLayoutId: string | null;
  departure: string;
  hours: string;
  minutes: string;
  days: number;
  validFrom: string;
  validTo: string;
  price: string;
  hasAirConditioning: boolean;
  driverId: string | null;
}

export type ScheduleField = keyof ScheduleFormValues;

/** Field errors as translation keys; a new schedule also needs a route, vehicle, seat layout and start date. */
export function scheduleErrors(
  values: ScheduleFormValues,
  creating: boolean,
  parsePrice: (input: string) => number | null,
): Partial<Record<ScheduleField, string>> {
  const errors: Partial<Record<ScheduleField, string>> = {};
  if (creating) {
    if (values.routeId === null) {
      errors.routeId = 'driver.schedules.chooseRoute';
    }
    if (values.vehicleId === null) {
      errors.vehicleId = 'driver.schedules.chooseVehicle';
    }
    if (values.seatLayoutId === null) {
      errors.seatLayoutId = 'driver.schedules.chooseLayout';
    }
    if (!isIsoDate(values.validFrom)) {
      errors.validFrom = 'driver.schedules.dateInvalid';
    }
  }
  if (parseTime(values.departure) === null) {
    errors.departure = 'driver.schedules.timeInvalid';
  }
  if (parseDuration(values.hours, values.minutes) === null) {
    errors.hours = 'driver.schedules.durationInvalid';
  }
  if (values.days === 0) {
    errors.days = 'driver.schedules.daysRequired';
  }
  const validTo = values.validTo.trim();
  if (
    validTo !== '' &&
    (!isIsoDate(validTo) || (isIsoDate(values.validFrom) && validTo < values.validFrom))
  ) {
    errors.validTo = 'driver.schedules.validToInvalid';
  }
  const price = parsePrice(values.price);
  if (price === null || price > 100_000) {
    errors.price = 'driver.schedules.priceInvalid';
  }
  return errors;
}
