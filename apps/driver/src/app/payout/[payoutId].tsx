import { unwrap } from '@payani/api';
import { errorMessage, formatDateTime, formatIsoDate, formatMoney } from '@payani/core';
import {
  Badge,
  Card,
  colors,
  Divider,
  LoadingView,
  MessageView,
  Row,
  Screen,
  spacing,
  Text,
} from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { ledgerTypeLabel, payoutStatusLabel, payoutStatusTone } from '@/lib/payouts';
import { queryKeys } from '@/lib/query';

/** One weekly payout: the totals, the bank transfer, and every ledger line it settles. */
export default function PayoutScreen() {
  const { payoutId } = useLocalSearchParams<{ payoutId: string }>();
  const { t, i18n } = useTranslation();
  const detail = useQuery({
    queryKey: queryKeys.payout(payoutId),
    queryFn: () =>
      unwrap(api.payment.GET('/api/payment/owner/payouts/{payoutId}', { params: { path: { payoutId } } })),
  });

  if (detail.isPending) {
    return <LoadingView />;
  }
  if (detail.error) {
    return (
      <MessageView
        icon="wallet-outline"
        tone="danger"
        title={errorMessage(detail.error, t)}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }

  const { payout, entries, payee } = detail.data;
  const money = (amount: number) => formatMoney(amount, i18n.language, payout.currency);
  return (
    <Screen refreshing={detail.isRefetching} onRefresh={() => void detail.refetch()}>
      <Card>
        <Text variant="small" muted>
          {formatIsoDate(payout.periodStart, i18n.language)} –{' '}
          {formatIsoDate(payout.periodEnd, i18n.language)}
        </Text>
        <Text variant="heading">{money(payout.netAmount)}</Text>
        <Badge label={payoutStatusLabel(payout.status, t)} tone={payoutStatusTone(payout.status)} />
        <Divider />
        <Row label={t('driver.earnings.fares')} value={money(payout.fares)} />
        <Row label={t('driver.earnings.commission')} value={`− ${money(payout.commission)}`} />
        <Row label={t('driver.earnings.refunds')} value={`− ${money(payout.refunds)}`} />
        <Row label={t('driver.earnings.cash')} value={`− ${money(payout.cashCollected)}`} />
        <Text variant="caption">{t('driver.payouts.cashHint')}</Text>
        {payout.paidAt && (
          <>
            <Divider />
            <Row label={t('driver.payouts.paidAt')} value={formatDateTime(payout.paidAt, i18n.language)} />
            <Row label={t('driver.payouts.reference')} value={payout.bankReference ?? ''} />
          </>
        )}
        {payee?.accountNumber && (
          <Row
            label={t('driver.payouts.account')}
            value={`${payee.bankName ?? ''} ···${payee.accountNumber.slice(-4)}`}
          />
        )}
      </Card>

      <Card>
        <Text variant="title">{t('driver.payouts.lines')}</Text>
        {entries.map((entry, index) => (
          <View key={entry.id} style={styles.entry}>
            {index > 0 && <Divider />}
            <View style={styles.entryRow}>
              <View style={styles.flex}>
                <Text variant="label">{ledgerTypeLabel(entry.entryType, t)}</Text>
                <Text variant="small" muted>
                  {entry.description}
                </Text>
                <Text variant="caption">{formatDateTime(entry.occurredAt, i18n.language)}</Text>
              </View>
              <Text variant="label" color={entry.amount < 0 ? colors.danger : colors.text}>
                {money(entry.amount)}
              </Text>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  entry: { gap: spacing.sm },
  entryRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
