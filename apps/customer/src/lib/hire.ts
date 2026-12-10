import {
  BookingStatus,
  HireRequestStatus,
  QuoteStatus,
  TransferDirection,
  TripType,
  VehicleType,
  type CreateHireRequest,
  type HireQuoteResponse,
  type TransferOption,
} from '@payani/api';
import type { Tone } from '@payani/ui';
import type { TFunction } from 'i18next';

import { normalizePhone } from './phone';

/** Sri Lanka keeps UTC+05:30 all year. */
const colomboOffsetMinutes = 330;
/** Booking Service takes requests at least 2 hours before pickup. */
export const minimumLeadMinutes = 120;

/** A Sri Lanka date (yyyy-MM-dd) and clock time as a UTC ISO string. */
export function colomboToUtc(isoDate: string, hour: number, minute: number): string {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - colomboOffsetMinutes * 60_000).toISOString();
}

/** The first pickup time worth offering: now plus the lead time, rounded up to the next quarter hour (Colombo). */
export function earliestPickup(now = new Date()): { isoDate: string; hour: number; minute: number } {
  const local = new Date(now.getTime() + (colomboOffsetMinutes + minimumLeadMinutes) * 60_000);
  const quarter = Math.ceil((local.getUTCMinutes() + local.getUTCSeconds() / 60) / 15) * 15;
  local.setUTCMinutes(quarter, 0, 0);
  return {
    isoDate: local.toISOString().slice(0, 10),
    hour: local.getUTCHours(),
    minute: local.getUTCMinutes(),
  };
}

export interface HireForm {
  tripType: typeof TripType.PrivateHire | typeof TripType.AirportTransfer;
  direction: TransferDirection;
  airportStopId: string | null;
  airportName: string | null;
  transferRate: TransferOption | null;
  pickupAddress: string;
  dropAddress: string;
  isoDate: string;
  hour: number;
  minute: number;
  passengerCount: number;
  luggageCount: number;
  vehicleType: VehicleType;
  needsAirConditioning: boolean;
  flightNumber: string;
  notes: string;
  contactName: string;
  contactPhone: string;
}

/** The address on the airport side is the airport itself. */
export function withAirportAddresses(form: HireForm): HireForm {
  if (form.tripType !== TripType.AirportTransfer || form.airportName === null) {
    return form;
  }
  return form.direction === TransferDirection.FromAirport
    ? { ...form, pickupAddress: form.airportName }
    : { ...form, dropAddress: form.airportName };
}

/** The first problem with the form as an i18n key, or null when it can be sent. */
export function hireFormProblem(form: HireForm, now = new Date()): string | null {
  if (form.tripType === TripType.AirportTransfer) {
    if (form.airportStopId === null) return 'hire.errors.airport';
    if (form.direction === TransferDirection.None) return 'hire.errors.direction';
  }
  if (form.pickupAddress.trim().length < 3) return 'hire.errors.pickup';
  if (form.dropAddress.trim().length < 3) return 'hire.errors.drop';
  const pickup = Date.parse(colomboToUtc(form.isoDate, form.hour, form.minute));
  if (pickup < now.getTime() + minimumLeadMinutes * 60_000) return 'hire.errors.tooSoon';
  if (form.passengerCount < 1 || form.passengerCount > 60) return 'hire.errors.passengers';
  if (form.transferRate !== null && form.passengerCount > form.transferRate.maxPassengers) {
    return 'hire.errors.rateTooSmall';
  }
  if (form.flightNumber.trim() !== '' && !/^[A-Za-z0-9 ]{2,10}$/.test(form.flightNumber.trim())) {
    return 'hire.errors.flight';
  }
  if (form.contactName.trim() === '') return 'hire.errors.contactName';
  if (normalizePhone(form.contactPhone) === null) return 'validation.phone';
  return null;
}

/** The API request for a checked form. */
export function toHireRequest(form: HireForm): CreateHireRequest {
  const airport = form.tripType === TripType.AirportTransfer;
  return {
    tripType: form.tripType,
    direction: airport ? form.direction : TransferDirection.None,
    airportStopId: airport ? form.airportStopId : null,
    transferRateId: airport ? (form.transferRate?.id ?? null) : null,
    pickupAddress: form.pickupAddress.trim(),
    dropAddress: form.dropAddress.trim(),
    pickupAtUtc: colomboToUtc(form.isoDate, form.hour, form.minute),
    passengerCount: form.passengerCount,
    luggageCount: form.luggageCount,
    vehicleType: form.transferRate?.vehicleType ?? form.vehicleType,
    needsAirConditioning: form.transferRate?.hasAirConditioning ?? form.needsAirConditioning,
    flightNumber: airport && form.flightNumber.trim() !== '' ? form.flightNumber.trim().toUpperCase() : null,
    notes: form.notes.trim() || null,
    contactName: form.contactName.trim(),
    contactPhone: normalizePhone(form.contactPhone) ?? form.contactPhone,
  };
}

/** Quotes the customer can still accept, cheapest first. */
export function openQuotes(quotes: readonly HireQuoteResponse[], now = new Date()): HireQuoteResponse[] {
  return quotes
    .filter((quote) => quote.status === QuoteStatus.Offered && Date.parse(quote.validUntil) > now.getTime())
    .sort((a, b) => a.price - b.price);
}

export function isRequestOpen(status: HireRequestStatus): boolean {
  return status === HireRequestStatus.Open || status === HireRequestStatus.Quoted;
}

/**
 * Live tracking is offered from an hour before departure until a few hours after arrival (12 hours after a hire's
 * pickup, which has no arrival time), for confirmed bookings only.
 */
export function canTrackLive(
  booking: { status: BookingStatus; departureUtc: string; arrivalUtc?: string | null },
  now = new Date(),
): boolean {
  if (booking.status !== BookingStatus.Confirmed) {
    return false;
  }
  const from = Date.parse(booking.departureUtc) - 60 * 60_000;
  const until =
    booking.arrivalUtc !== undefined && booking.arrivalUtc !== null
      ? Date.parse(booking.arrivalUtc) + 3 * 60 * 60_000
      : Date.parse(booking.departureUtc) + 12 * 60 * 60_000;
  return now.getTime() >= from && now.getTime() <= until;
}

export function hireStatusTone(status: HireRequestStatus): Tone {
  switch (status) {
    case HireRequestStatus.Open:
      return 'neutral';
    case HireRequestStatus.Quoted:
      return 'info';
    case HireRequestStatus.Accepted:
      return 'success';
    case HireRequestStatus.Cancelled:
      return 'danger';
    case HireRequestStatus.Expired:
      return 'neutral';
  }
}

export function hireStatusLabel(status: HireRequestStatus, t: TFunction): string {
  switch (status) {
    case HireRequestStatus.Open:
      return t('hire.status.open');
    case HireRequestStatus.Quoted:
      return t('hire.status.quoted');
    case HireRequestStatus.Accepted:
      return t('hire.status.accepted');
    case HireRequestStatus.Cancelled:
      return t('hire.status.cancelled');
    case HireRequestStatus.Expired:
      return t('hire.status.expired');
  }
}
