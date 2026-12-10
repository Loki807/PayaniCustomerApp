import { TripStatus, unwrap, type ManifestPassenger, type TripManifest } from '@payani/api';
import { errorMessage, formatDateTime, formatMoney, formatTime, tripTypeLabel } from '@payani/core';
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
  TextField,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { GpsBanner } from '@/components/GpsBanner';
import { PassengerCard } from '@/components/PassengerCard';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { startTripGps, stopTripGps, useGps } from '@/lib/gps';
import { cashRowIds, matchesSearch, sortPassengers } from '@/lib/manifest';
import { queryKeys } from '@/lib/query';
import { tripStatusLabel, tripStatusTone } from '@/lib/trip-status';

/** Trip day for a scheduled bus or van: start, passengers and boarding, cash, end. */
export default function TripScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const gps = useGps();
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const trip = useQuery({
    queryKey: queryKeys.trip(tripId, i18n.language),
    queryFn: () => unwrap(api.trip.GET('/api/trip/fleet/trips/{tripId}', { params: { path: { tripId } } })),
  });
  const manifest = useQuery({
    queryKey: queryKeys.manifest(tripId),
    queryFn: () =>
      unwrap(
        api.booking.GET('/api/booking/fleet/trips/{tripId}/passengers', { params: { path: { tripId } } }),
      ),
    refetchInterval: 20_000,
  });

  const gpsNotice = { title: t('driver.gps.noticeTitle'), body: t('driver.gps.noticeBody') };

  async function shareLocation() {
    const mode = await startTripGps(tripId, gpsNotice);
    if (mode === null) {
      setError(gpsProblemText());
    }
  }

  function gpsProblemText(): string {
    const problem = useGps.getState().problem;
    return problem === 'servicesOff' ? t('driver.gps.servicesOff') : t('driver.gps.permission');
  }

  const start = useMutation({
    mutationFn: () =>
      unwrap(api.trip.POST('/api/trip/fleet/trips/{tripId}/start', { params: { path: { tripId } } })),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['fleet-trip', tripId] });
      await queryClient.invalidateQueries({ queryKey: ['fleet-trips'] });
      await shareLocation();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const complete = useMutation({
    mutationFn: async () => {
      const ok = await confirm(
        t('driver.trip.endTitle'),
        t('driver.trip.endMessage'),
        t('driver.trip.end'),
        t('common.cancel'),
      );
      if (!ok) {
        return false;
      }
      await unwrap(
        api.trip.POST('/api/trip/fleet/trips/{tripId}/complete', { params: { path: { tripId } } }),
      );
      return true;
    },
    onSuccess: async (ended) => {
      if (!ended) return;
      setError(null);
      if (useGps.getState().tripId === tripId) {
        await stopTripGps();
      }
      await queryClient.invalidateQueries({ queryKey: ['fleet-trip', tripId] });
      await queryClient.invalidateQueries({ queryKey: ['fleet-trips'] });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function updatePassenger(updated: ManifestPassenger) {
    queryClient.setQueryData<TripManifest>(queryKeys.manifest(tripId), (current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) => (item.passengerId === updated.passengerId ? updated : item)),
          }
        : current,
    );
    void manifest.refetch();
  }

  const board = useMutation({
    mutationFn: (passengerId: string) =>
      unwrap(
        api.booking.POST('/api/booking/fleet/passengers/{passengerId}/board', {
          params: { path: { passengerId } },
        }),
      ),
    onSuccess: updatePassenger,
    onError: (failure) => setError(errorMessage(failure, t)),
  });
  const noShow = useMutation({
    mutationFn: (passengerId: string) =>
      unwrap(
        api.booking.POST('/api/booking/fleet/passengers/{passengerId}/no-show', {
          params: { path: { passengerId } },
        }),
      ),
    onSuccess: updatePassenger,
    onError: (failure) => setError(errorMessage(failure, t)),
  });
  const cash = useMutation({
    mutationFn: (bookingId: string) =>
      unwrap(
        api.booking.POST('/api/booking/fleet/bookings/{bookingId}/cash-collected', {
          params: { path: { bookingId } },
        }),
      ),
    onSuccess: (updated) => queryClient.setQueryData(queryKeys.manifest(tripId), updated),
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  if (trip.isPending) {
    return <LoadingView />;
  }
  if (trip.error) {
    return (
      <MessageView
        icon="alert-circle-outline"
        tone="danger"
        title={errorMessage(trip.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void trip.refetch()}
      />
    );
  }

  const { trip: item, detail } = trip.data;
  const running = item.status === TripStatus.InProgress;
  const canStart = item.status === TripStatus.Scheduled || item.status === TripStatus.Boarding;
  const passengers = sortPassengers(manifest.data?.items ?? []).filter((passenger) =>
    matchesSearch(passenger, search),
  );
  const cashRows = cashRowIds(passengers);
  const busy = board.isPending || noShow.isPending || cash.isPending;
  const sharingHere = gps.tripId === tripId;
  const firstStop = detail.stops[0];
  const lastStop = detail.stops[detail.stops.length - 1];

  return (
    <Screen
      refreshing={manifest.isRefetching}
      onRefresh={() => {
        void trip.refetch();
        void manifest.refetch();
      }}
      footer={
        <>
          {error !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" testID="trip-error">
              {error}
            </Text>
          )}
          {canStart && (
            <Button
              title={t('driver.trip.start')}
              icon="play"
              onPress={() => start.mutate()}
              loading={start.isPending}
              testID="start-trip"
            />
          )}
          {running && (
            <View style={styles.footerRow}>
              <Button
                title={t('driver.scan.button')}
                icon="qr-code-outline"
                onPress={() => router.push({ pathname: '/scan/[tripId]', params: { tripId } })}
                style={styles.flex}
                testID="scan"
              />
              <Button
                title={t('driver.trip.end')}
                variant="danger"
                onPress={() => complete.mutate()}
                loading={complete.isPending}
                style={styles.flex}
                testID="end-trip"
              />
            </View>
          )}
        </>
      }
    >
      <Card>
        <View style={styles.header}>
          <Text variant="title" style={styles.flex}>
            {item.routeName}
          </Text>
          <Badge label={tripStatusLabel(item.status, t)} tone={tripStatusTone(item.status)} />
        </View>
        <Row label={t('driver.trip.departs')} value={formatDateTime(item.departureUtc, i18n.language)} />
        <Row label={t('driver.trip.arrives')} value={formatTime(item.arrivalUtc, i18n.language)} />
        {firstStop && lastStop && (
          <Row
            label={t('driver.trip.stops')}
            value={`${firstStop.stop.name} → ${lastStop.stop.name} (${detail.stops.length})`}
          />
        )}
        <Row
          label={t('driver.trip.vehicle')}
          value={`${tripTypeLabel(item.tripType, t)} · ${item.vehicleRegistration ?? ''}`}
        />
        {item.driverName ? <Row label={t('driver.trip.driver')} value={item.driverName} /> : null}
      </Card>

      {running && !sharingHere && (
        <Card>
          <Text variant="label">{t('driver.gps.offTitle')}</Text>
          <Text variant="small" muted>
            {t('driver.gps.offMessage')}
          </Text>
          <Button
            variant="secondary"
            icon="navigate-outline"
            title={t('driver.gps.share')}
            onPress={shareLocation}
          />
        </Card>
      )}
      <GpsBanner tripId={tripId} />

      {manifest.data && (
        <Card>
          <View style={styles.counts}>
            <Count
              label={t('driver.passengers.boarded')}
              value={manifest.data.boarded}
              tone={colors.primaryDark}
            />
            <Count label={t('driver.passengers.waiting')} value={manifest.data.waiting} tone={colors.text} />
            <Count label={t('driver.passengers.noShow')} value={manifest.data.noShow} tone={colors.warning} />
          </View>
          {manifest.data.cashToCollect > 0 && (
            <Row
              strong
              label={t('driver.passengers.cashToCollect')}
              value={formatMoney(manifest.data.cashToCollect, i18n.language, manifest.data.currency)}
            />
          )}
        </Card>
      )}

      <Text variant="title">{t('driver.passengers.title', { count: manifest.data?.passengers ?? 0 })}</Text>
      {(manifest.data?.passengers ?? 0) > 5 && (
        <TextField
          label={t('driver.passengers.search')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          testID="passenger-search"
        />
      )}
      {manifest.isPending && <LoadingView />}
      {manifest.error && (
        <MessageView
          tone="danger"
          title={errorMessage(manifest.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => void manifest.refetch()}
        />
      )}
      {manifest.data && manifest.data.items.length === 0 && (
        <MessageView icon="people-outline" title={t('driver.passengers.none')} />
      )}
      {passengers.map((passenger) => (
        <PassengerCard
          key={passenger.passengerId}
          passenger={passenger}
          currency={manifest.data?.currency ?? 'LKR'}
          showCash={cashRows.has(passenger.passengerId)}
          busy={busy}
          onBoard={() => board.mutate(passenger.passengerId)}
          onNoShow={() => noShow.mutate(passenger.passengerId)}
          onCash={() => cash.mutate(passenger.bookingId)}
        />
      ))}
    </Screen>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <View style={styles.count}>
      <Text variant="heading" color={tone}>
        {value}
      </Text>
      <Text variant="caption">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1 },
  footerRow: { flexDirection: 'row', gap: spacing.sm },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  count: { alignItems: 'center' },
});
