import { BookingStatus, PaymentMethod, PaymentState, TripType, VehicleType } from '@payani/api';
import type { Tone } from '@payani/ui';
import type { TFunction } from 'i18next';

export function bookingStatusLabel(status: BookingStatus, t: TFunction): string {
  switch (status) {
    case BookingStatus.Pending:
      return t('status.pending');
    case BookingStatus.Confirmed:
      return t('status.confirmed');
    case BookingStatus.Cancelled:
      return t('status.cancelled');
    case BookingStatus.Expired:
      return t('status.expired');
    case BookingStatus.Completed:
      return t('status.completed');
  }
}

export function bookingStatusTone(status: BookingStatus): Tone {
  switch (status) {
    case BookingStatus.Confirmed:
    case BookingStatus.Completed:
      return 'success';
    case BookingStatus.Pending:
      return 'warning';
    case BookingStatus.Cancelled:
      return 'danger';
    case BookingStatus.Expired:
      return 'neutral';
  }
}

export function paymentStateLabel(state: PaymentState, t: TFunction): string {
  switch (state) {
    case PaymentState.Unpaid:
      return t('payment.unpaid');
    case PaymentState.Paid:
      return t('payment.paid');
    case PaymentState.CashDue:
      return t('payment.cashDue');
    case PaymentState.CashCollected:
      return t('payment.cashCollected');
    case PaymentState.Refunded:
      return t('payment.refunded');
    case PaymentState.PartiallyRefunded:
      return t('payment.partlyRefunded');
  }
}

export function paymentStateTone(state: PaymentState): Tone {
  switch (state) {
    case PaymentState.Paid:
    case PaymentState.CashCollected:
      return 'success';
    case PaymentState.CashDue:
      return 'warning';
    case PaymentState.Refunded:
    case PaymentState.PartiallyRefunded:
      return 'info';
    case PaymentState.Unpaid:
      return 'neutral';
  }
}

export function paymentMethodLabel(method: PaymentMethod, t: TFunction): string {
  return method === PaymentMethod.PayHere ? t('payment.methodCard') : t('payment.methodCash');
}

export function tripTypeLabel(type: TripType, t: TFunction): string {
  switch (type) {
    case TripType.Bus:
      return t('tripType.bus');
    case TripType.SharedVan:
      return t('tripType.sharedVan');
    case TripType.PrivateHire:
      return t('tripType.privateHire');
    case TripType.AirportTransfer:
      return t('tripType.airport');
  }
}

export function vehicleTypeLabel(type: VehicleType, t: TFunction): string {
  switch (type) {
    case VehicleType.Bus:
      return t('vehicle.bus');
    case VehicleType.Van:
      return t('vehicle.van');
    case VehicleType.Car:
      return t('vehicle.car');
  }
}
