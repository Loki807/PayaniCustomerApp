import { LedgerEntryType, PayoutStatus } from '@payani/api';
import type { Tone } from '@payani/ui';
import type { TFunction } from 'i18next';

export function payoutStatusLabel(status: PayoutStatus, t: TFunction): string {
  switch (status) {
    case PayoutStatus.Draft:
      return t('driver.payouts.status.draft');
    case PayoutStatus.Approved:
      return t('driver.payouts.status.approved');
    case PayoutStatus.Paid:
      return t('driver.payouts.status.paid');
    case PayoutStatus.Failed:
      return t('driver.payouts.status.failed');
    case PayoutStatus.Cancelled:
      return t('driver.payouts.status.cancelled');
  }
}

export function payoutStatusTone(status: PayoutStatus): Tone {
  switch (status) {
    case PayoutStatus.Paid:
      return 'success';
    case PayoutStatus.Approved:
      return 'info';
    case PayoutStatus.Draft:
      return 'warning';
    case PayoutStatus.Failed:
      return 'danger';
    case PayoutStatus.Cancelled:
      return 'neutral';
  }
}

export function ledgerTypeLabel(type: LedgerEntryType, t: TFunction): string {
  switch (type) {
    case LedgerEntryType.Fare:
      return t('driver.ledger.fare');
    case LedgerEntryType.Commission:
      return t('driver.ledger.commission');
    case LedgerEntryType.Refund:
      return t('driver.ledger.refund');
    case LedgerEntryType.CashCollected:
      return t('driver.ledger.cash');
    case LedgerEntryType.Payout:
      return t('driver.ledger.payout');
    case LedgerEntryType.Adjustment:
      return t('driver.ledger.adjustment');
  }
}
