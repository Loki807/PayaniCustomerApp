import type { PositionFix } from '@payani/api';

/** What expo-location reports for one fix (the fields the queue needs). */
export interface LocationReading {
  timestamp: number;
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
    heading: number | null;
  };
}

/** The most fixes Tracking Service takes in one request. */
export const maxBatch = 200;
/** Fixes kept while offline; the oldest go first, the passengers only need the latest. */
export const maxQueued = 1_000;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/** Turns expo-location readings into the API's fixes: km/h instead of m/s, no heading when the phone has none. */
export function toFixes(readings: readonly LocationReading[]): PositionFix[] {
  return readings
    .filter(
      (reading) => Number.isFinite(reading.coords.latitude) && Number.isFinite(reading.coords.longitude),
    )
    .map((reading) => {
      const { speed, heading, accuracy } = reading.coords;
      return {
        latitude: round(reading.coords.latitude, 6),
        longitude: round(reading.coords.longitude, 6),
        speedKmh: speed !== null && speed >= 0 ? round(speed * 3.6, 1) : null,
        heading: heading !== null && heading >= 0 ? round(heading % 360, 1) : null,
        accuracyMeters: accuracy !== null && accuracy >= 0 ? round(accuracy, 1) : null,
        recordedAtUtc: new Date(reading.timestamp).toISOString(),
      };
    });
}

/** Fixes waiting to be sent, oldest first. */
export class PositionQueue {
  private items: PositionFix[] = [];

  get size(): number {
    return this.items.length;
  }

  add(fixes: readonly PositionFix[]): void {
    this.items.push(...fixes);
    this.items.sort((a, b) => Date.parse(a.recordedAtUtc) - Date.parse(b.recordedAtUtc));
    if (this.items.length > maxQueued) {
      this.items = this.items.slice(this.items.length - maxQueued);
    }
  }

  /** The next batch to send; it stays queued until `remove` confirms it was accepted. */
  peek(): PositionFix[] {
    return this.items.slice(0, maxBatch);
  }

  remove(count: number): void {
    this.items = this.items.slice(count);
  }

  clear(): void {
    this.items = [];
  }
}
