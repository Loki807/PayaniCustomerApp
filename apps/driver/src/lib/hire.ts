import { TransferDirection, TripType, type OpenHireRequest, type OwnerVehicleResponse } from '@payani/api';
import type { TFunction } from 'i18next';

/** "Airport transfer · from the airport" or "Private hire". */
export function requestTitle(request: OpenHireRequest, t: TFunction): string {
  if (request.tripType !== TripType.AirportTransfer) {
    return t('tripType.privateHire');
  }
  const direction =
    request.direction === TransferDirection.FromAirport
      ? t('driver.job.fromAirport')
      : t('driver.job.toAirport');
  return `${t('tripType.airport')} · ${direction}`;
}

/** True when the vehicle is what the customer asked for: the same type, and A/C when they want it. */
export function matchesAsk(
  vehicle: OwnerVehicleResponse,
  request: Pick<OpenHireRequest, 'vehicleType' | 'needsAirConditioning'>,
): boolean {
  return (
    vehicle.vehicleType === request.vehicleType &&
    (!request.needsAirConditioning || vehicle.hasAirConditioning)
  );
}

/**
 * Vehicles that can take the request, as Booking Service checks it: active and with a seat for everyone. Those that
 * match the customer's ask come first; the others can still be offered (the customer sees the vehicle and decides).
 */
export function quotableVehicles(
  vehicles: readonly OwnerVehicleResponse[],
  request: Pick<OpenHireRequest, 'passengerCount' | 'vehicleType' | 'needsAirConditioning'>,
): OwnerVehicleResponse[] {
  return vehicles
    .filter((vehicle) => vehicle.isActive && vehicle.seatCount >= request.passengerCount)
    .sort(
      (a, b) => Number(matchesAsk(b, request)) - Number(matchesAsk(a, request)) || a.seatCount - b.seatCount,
    );
}

/** Parses a rupee amount typed by the owner ("12,500" or "12500.50"); null when it is not a positive number. */
export function parsePrice(input: string): number | null {
  const compact = input.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) {
    return null;
  }
  const value = Number(compact);
  return value > 0 && value <= 10_000_000 ? value : null;
}
