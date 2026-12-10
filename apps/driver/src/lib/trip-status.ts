import { InventoryStatus, PassengerStatus, TripStatus } from '@payani/api';
import type { Tone } from '@payani/ui';
import type { TFunction } from 'i18next';

export function tripStatusLabel(status: TripStatus, t: TFunction): string {
  switch (status) {
    case TripStatus.Scheduled:
      return t('driver.status.scheduled');
    case TripStatus.Boarding:
      return t('driver.status.boarding');
    case TripStatus.InProgress:
      return t('driver.status.running');
    case TripStatus.Completed:
      return t('driver.status.completed');
    case TripStatus.Cancelled:
      return t('driver.status.cancelled');
  }
}

export function tripStatusTone(status: TripStatus): Tone {
  switch (status) {
    case TripStatus.InProgress:
      return 'info';
    case TripStatus.Completed:
      return 'success';
    case TripStatus.Cancelled:
      return 'danger';
    case TripStatus.Scheduled:
    case TripStatus.Boarding:
      return 'neutral';
  }
}

/** A hire job's state, from its seat inventory row: Open until started, Departed while running. */
export function jobStatusLabel(status: InventoryStatus, t: TFunction): string {
  switch (status) {
    case InventoryStatus.Open:
    case InventoryStatus.Closed:
      return t('driver.status.scheduled');
    case InventoryStatus.Departed:
      return t('driver.status.running');
    case InventoryStatus.Completed:
      return t('driver.status.completed');
    case InventoryStatus.Cancelled:
      return t('driver.status.cancelled');
  }
}

export function jobStatusTone(status: InventoryStatus): Tone {
  switch (status) {
    case InventoryStatus.Departed:
      return 'info';
    case InventoryStatus.Completed:
      return 'success';
    case InventoryStatus.Cancelled:
      return 'danger';
    case InventoryStatus.Open:
    case InventoryStatus.Closed:
      return 'neutral';
  }
}

export function passengerStatusLabel(status: PassengerStatus, t: TFunction): string {
  switch (status) {
    case PassengerStatus.Booked:
      return t('driver.passengers.waiting');
    case PassengerStatus.Boarded:
      return t('driver.passengers.boarded');
    case PassengerStatus.NoShow:
      return t('driver.passengers.noShow');
    case PassengerStatus.Cancelled:
      return t('driver.passengers.cancelled');
  }
}

export function passengerStatusTone(status: PassengerStatus): Tone {
  switch (status) {
    case PassengerStatus.Boarded:
      return 'success';
    case PassengerStatus.NoShow:
      return 'warning';
    case PassengerStatus.Cancelled:
      return 'danger';
    case PassengerStatus.Booked:
      return 'neutral';
  }
}
