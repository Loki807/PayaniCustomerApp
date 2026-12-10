import Ionicons from '@expo/vector-icons/Ionicons';
import { InventoryStatus, PaymentState, TransferDirection, unwrap, type HireJob } from '@payani/api';
import {
  displayPhone,
  errorMessage,
  formatDateTime,
  formatMoney,
  paymentMethodLabel,
  paymentStateLabel,
  paymentStateTone,
  tripTypeLabel,
} from '@payani/core';
import {
  Badge,
  Button,
  Card,
  colors,
  LoadingView,
  MessageView,
  Row,
  Screen,
  spacing,
  Text,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { GpsBanner } from '@/components/GpsBanner';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { startTripGps, stopTripGps, useGps } from '@/lib/gps';
import { queryKeys } from '@/lib/query';
import { jobStatusLabel, jobStatusTone } from '@/lib/trip-status';

/** A private hire or airport transfer the owner won: customer, pickup, start, cash and end. */
export default function JobScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const gps = useGps();
  const [error, setError] = useState<string | null>(null);

  const jobs = useQuery({
    queryKey: queryKeys.jobs,
    queryFn: () => unwrap(api.booking.GET('/api/booking/fleet/hire-jobs')),
    refetchInterval: 30_000,
  });
  const job = jobs.data?.find((candidate) => candidate.bookingId === bookingId);

  function replaceJob(updated: HireJob) {
    queryClient.setQueryData<HireJob[]>(queryKeys.jobs, (current) =>
      current?.map((candidate) => (candidate.bookingId === updated.bookingId ? updated : candidate)),
    );
  }

  async function shareLocation(tripId: string) {
    const mode = await startTripGps(tripId, {
      title: t('driver.gps.noticeTitle'),
      body: t('driver.gps.noticeBody'),
    });
    if (mode === null) {
      setError(
        useGps.getState().problem === 'servicesOff'
          ? t('driver.gps.servicesOff')
          : t('driver.gps.permission'),
      );
    }
  }

  const start = useMutation({
    mutationFn: () =>
      unwrap(
        api.booking.POST('/api/booking/fleet/hire-jobs/{bookingId}/start', {
          params: { path: { bookingId } },
        }),
      ),
    onSuccess: async (updated) => {
      setError(null);
      replaceJob(updated);
      await shareLocation(updated.tripId);
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const complete = useMutation({
    mutationFn: async () => {
      const ok = await confirm(
        t('driver.job.endTitle'),
        t('driver.job.endMessage'),
        t('driver.trip.end'),
        t('common.cancel'),
      );
      if (!ok) return null;
      return unwrap(
        api.booking.POST('/api/booking/fleet/hire-jobs/{bookingId}/complete', {
          params: { path: { bookingId } },
        }),
      );
    },
    onSuccess: async (updated) => {
      if (updated === null) return;
      setError(null);
      replaceJob(updated);
      if (useGps.getState().tripId === updated.tripId) {
        await stopTripGps();
      }
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const cash = useMutation({
    mutationFn: () =>
      unwrap(
        api.booking.POST('/api/booking/fleet/bookings/{bookingId}/cash-collected', {
          params: { path: { bookingId } },
        }),
      ),
    onSuccess: () => void jobs.refetch(),
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  if (jobs.isPending) {
    return <LoadingView />;
  }
  if (jobs.error || job === undefined) {
    return (
      <MessageView
        icon="alert-circle-outline"
        tone="danger"
        title={jobs.error ? errorMessage(jobs.error, t) : t('driver.job.notFound')}
        actionLabel={t('common.retry')}
        onAction={() => void jobs.refetch()}
      />
    );
  }

  const running = job.jobStatus === InventoryStatus.Departed;
  const canStart = job.jobStatus === InventoryStatus.Open;
  const direction =
    job.direction === TransferDirection.FromAirport
      ? t('driver.job.fromAirport')
      : job.direction === TransferDirection.ToAirport
        ? t('driver.job.toAirport')
        : null;

  return (
    <Screen
      refreshing={jobs.isRefetching}
      onRefresh={() => void jobs.refetch()}
      footer={
        <>
          {error !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          {canStart && (
            <Button
              title={t('driver.job.start')}
              icon="play"
              onPress={() => start.mutate()}
              loading={start.isPending}
              testID="start-job"
            />
          )}
          {running && (
            <Button
              title={t('driver.trip.end')}
              variant="danger"
              onPress={() => complete.mutate()}
              loading={complete.isPending}
              testID="end-job"
            />
          )}
        </>
      }
    >
      <Card>
        <View style={styles.header}>
          <Text variant="title" style={styles.flex}>
            {tripTypeLabel(job.tripType, t)}
            {direction !== null ? ` · ${direction}` : ''}
          </Text>
          <Badge label={jobStatusLabel(job.jobStatus, t)} tone={jobStatusTone(job.jobStatus)} />
        </View>
        <Row label={t('driver.job.pickupAt')} value={formatDateTime(job.pickupAtUtc, i18n.language)} />
        <Row label={t('driver.job.pickup')} value={job.pickupAddress} />
        <Row label={t('driver.job.drop')} value={job.dropAddress} />
        <Row label={t('driver.job.passengersLabel')} value={String(job.passengerCount)} />
        <Row label={t('driver.job.luggage')} value={String(job.luggageCount)} />
        {job.flightNumber ? <Row label={t('driver.job.flightLabel')} value={job.flightNumber} /> : null}
        {job.vehicleDescription ? (
          <Row label={t('driver.trip.vehicle')} value={job.vehicleDescription} />
        ) : null}
        {job.notes ? (
          <Text variant="small" muted>
            {job.notes}
          </Text>
        ) : null}
        <Text variant="caption">{job.bookingReference}</Text>
      </Card>

      {running && gps.tripId !== job.tripId && (
        <Card>
          <Text variant="label">{t('driver.gps.offTitle')}</Text>
          <Text variant="small" muted>
            {t('driver.gps.offMessage')}
          </Text>
          <Button
            variant="secondary"
            icon="navigate-outline"
            title={t('driver.gps.share')}
            onPress={() => void shareLocation(job.tripId)}
          />
        </Card>
      )}
      <GpsBanner tripId={job.tripId} />

      <Card>
        <Text variant="label">{t('driver.job.customer')}</Text>
        <Text>{job.contactName}</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('driver.passengers.call', { name: job.contactName })}
          onPress={() => void Linking.openURL(`tel:${job.contactPhone}`)}
          style={styles.phone}
        >
          <Ionicons name="call-outline" size={18} color={colors.primaryDark} />
          <Text color={colors.primaryDark}>{displayPhone(job.contactPhone)}</Text>
        </Pressable>
      </Card>

      <Card>
        <Row
          strong
          label={t('driver.job.price')}
          value={formatMoney(job.price, i18n.language, job.currency)}
        />
        <Row label={t('driver.job.payment')} value={paymentMethodLabel(job.paymentMethod, t)} />
        <Badge label={paymentStateLabel(job.paymentState, t)} tone={paymentStateTone(job.paymentState)} />
        {job.paymentState === PaymentState.CashDue && (
          <>
            <Text variant="label" color={colors.warning}>
              {t('driver.passengers.cashDue', {
                amount: formatMoney(job.cashDue, i18n.language, job.currency),
              })}
            </Text>
            <Button
              variant="secondary"
              icon="cash-outline"
              title={t('driver.passengers.cashReceived')}
              onPress={() => cash.mutate()}
              loading={cash.isPending}
              testID="job-cash"
            />
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1 },
  phone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
});
