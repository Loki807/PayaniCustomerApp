import { PayoutStatus, unwrap } from '@payani/api';
import { errorMessage, formatIsoDate, formatMoney } from '@payani/core';
import { Card, colors, Divider, LoadingView, MessageView, Row, Screen, Segmented, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LinkRow } from '@/components/LinkRow';
import { api } from '@/lib/api';
import { earningsPeriods, periodRange, type EarningsPeriod } from '@/lib/earnings';
import { payoutStatusLabel, payoutStatusTone } from '@/lib/payouts';
import { queryKeys } from '@/lib/query';

/** What the owner earned in a period, what Payani still owes, and the weekly payouts. */
export default function EarningsScreen() {
  const { t, i18n } = useTranslation();
  const [period, setPeriod] = useState<EarningsPeriod>('thisWeek');
  const range = periodRange(period);
  const earnings = useQuery({
    queryKey: queryKeys.earnings(range.from, range.to),
    queryFn: () => unwrap(api.payment.GET('/api/payment/owner/earnings', { params: { query: range } })),
  });
  const payouts = useQuery({
    queryKey: queryKeys.payouts,
    queryFn: () =>
      unwrap(api.payment.GET('/api/payment/owner/payouts', { params: { query: { pageSize: 20 } } })),
  });
  const money = (amount: number) => formatMoney(amount, i18n.language, earnings.data?.currency);

  return (
    <Screen
      refreshing={earnings.isRefetching || payouts.isRefetching}
      onRefresh={() => {
        void earnings.refetch();
        void payouts.refetch();
      }}
    >
      <Segmented<EarningsPeriod>
        testID="earnings-period"
        value={period}
        onChange={setPeriod}
        options={earningsPeriods.map((value) => ({ value, label: t(`driver.earnings.${value}`) }))}
      />
      {earnings.isPending && <LoadingView />}
      {earnings.error && (
        <MessageView
          icon="wallet-outline"
          tone="danger"
          title={errorMessage(earnings.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => void earnings.refetch()}
        />
      )}
      {earnings.data && (
        <Card>
          <Text variant="small" muted>
            {formatIsoDate(earnings.data.from, i18n.language)} –{' '}
            {formatIsoDate(earnings.data.to, i18n.language)}
          </Text>
          <Text variant="label">{t('driver.earnings.net')}</Text>
          <Text variant="heading" testID="earned">
            {money(earnings.data.earned)}
          </Text>
          <Text variant="small" muted>
            {t('driver.earnings.earnedHint', { count: earnings.data.bookings })}
          </Text>
          <Divider />
          <Row label={t('driver.earnings.fares')} value={money(earnings.data.fares)} />
          <Row label={t('driver.earnings.commission')} value={`− ${money(earnings.data.commission)}`} />
          <Row label={t('driver.earnings.refunds')} value={`− ${money(earnings.data.refunds)}`} />
          <Row label={t('driver.earnings.cash')} value={`− ${money(earnings.data.cashCollected)}`} />
          <Row label={t('driver.earnings.paidOut')} value={money(earnings.data.paidOut)} />
          <Divider />
          <Row
            strong
            label={
              earnings.data.openBalance >= 0 ? t('driver.earnings.owedToYou') : t('driver.earnings.youOwe')
            }
            value={money(Math.abs(earnings.data.openBalance))}
          />
          <Text variant="caption">{t('driver.earnings.balanceHint')}</Text>
        </Card>
      )}

      <Card>
        <Text variant="title">{t('driver.payouts.title')}</Text>
        {payouts.isPending && <Text muted>{t('common.loading')}</Text>}
        {payouts.error && <Text color={colors.danger}>{errorMessage(payouts.error, t)}</Text>}
        {payouts.data?.items.length === 0 && (
          <Text variant="small" muted>
            {t('driver.payouts.none')}
          </Text>
        )}
        {payouts.data?.items.map((payout) => (
          <LinkRow
            key={payout.id}
            icon={payout.status === PayoutStatus.Paid ? 'checkmark-circle-outline' : 'time-outline'}
            title={`${formatIsoDate(payout.periodStart, i18n.language)} – ${formatIsoDate(payout.periodEnd, i18n.language)}`}
            detail={formatMoney(payout.netAmount, i18n.language, payout.currency)}
            badge={{ label: payoutStatusLabel(payout.status, t), tone: payoutStatusTone(payout.status) }}
            onPress={() => router.push({ pathname: '/payout/[payoutId]', params: { payoutId: payout.id } })}
            testID={`payout-${payout.id}`}
          />
        ))}
        <Text variant="caption">{t('driver.payouts.hint')}</Text>
      </Card>
    </Screen>
  );
}
