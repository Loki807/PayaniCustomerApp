import { PassengerStatus, PaymentState, type ManifestPassenger } from '@payani/api';

/** Waiting passengers first (by pickup point, then seat), then no-shows, then those on board. */
export function sortPassengers(items: readonly ManifestPassenger[]): ManifestPassenger[] {
  const rank: Record<PassengerStatus, number> = {
    [PassengerStatus.Booked]: 0,
    [PassengerStatus.NoShow]: 1,
    [PassengerStatus.Boarded]: 2,
    [PassengerStatus.Cancelled]: 3,
  };
  return [...items].sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      (a.pickupPointName ?? a.fromStopName ?? '').localeCompare(b.pickupPointName ?? b.fromStopName ?? '') ||
      (a.seatNumber ?? '').localeCompare(b.seatNumber ?? '', undefined, { numeric: true }) ||
      a.fullName.localeCompare(b.fullName),
  );
}

/** Name, booking reference, seat or phone, ignoring case and spaces. */
export function matchesSearch(passenger: ManifestPassenger, search: string): boolean {
  const needle = search.replace(/\s+/g, '').toLowerCase();
  if (needle === '') {
    return true;
  }
  return [passenger.fullName, passenger.bookingReference, passenger.seatNumber ?? '', passenger.phoneNumber]
    .map((value) => value.replace(/\s+/g, '').toLowerCase())
    .some((value) => value.includes(needle));
}

/** The passenger whose row carries the booking's "cash received" button: the first one listed for that booking. */
export function cashRowIds(items: readonly ManifestPassenger[]): Set<string> {
  const seen = new Set<string>();
  const rows = new Set<string>();
  for (const passenger of items) {
    if (passenger.paymentState === PaymentState.CashDue && !seen.has(passenger.bookingId)) {
      seen.add(passenger.bookingId);
      rows.add(passenger.passengerId);
    }
  }
  return rows;
}
