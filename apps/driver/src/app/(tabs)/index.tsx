import { InventoryStatus, TripStatus, unwrap, type HireJob, type TripListItem } from '@payani/api';
import {
  addDays,
  colomboToday,
  errorMessage,
  formatMoney,
  formatTime,
  toIsoDate,
  tripTypeLabel,
} from '@payani/core';
import { Badge, Card, LoadingView, MessageView, Screen, Segmented, spacing, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { GpsBanner } from '@/components/GpsBanner';
import { Meta } from '@/components/Meta';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query';
import { jobStatusLabel, jobStatusTone, tripStatusLabel, tripStatusTone } from '@/lib/trip-status';

type Day = 'today' | 'tomorrow';

/** The day's work: scheduled bus and van trips, plus private hires and airport transfers. */
export default function TodayScreen() {
  const { t } = useTranslation();
  const [day, setDay] = useState<Day>('today');
  const today = colomboToday();
  const date = day === 'today' ? today : addDays(today, 1);

  const trips = useQuery({
    queryKey: queryKeys.trips(date),
    queryFn: () => unwrap(api.trip.GET('/api/trip/fleet/trips', { params: { query: { date } } })),
    refetchInterval: 60_000,
  });
  const jobs = useQuery({
    queryKey: queryKeys.jobs,
    queryFn: () => unwrap(api.booking.GET('/api/booking/fleet/hire-jobs')),
    refetchInterval: 60_000,
  });

  const dayJobs = (jobs.data ?? []).filter(
    (job) => toIsoDate(new Date(job.pickupAtUtc)) === date || job.jobStatus === InventoryStatus.Departed,
  );
  const loading = trips.isPending || jobs.isPending;
  const failure = trips.error ?? jobs.error;
  const empty = !loading && (trips.data?.length ?? 0) === 0 && dayJobs.length === 0;

  return (
    <Screen
      refreshing={trips.isRefetching || jobs.isRefetching}
      onRefresh={() => {
        void trips.refetch();
        void jobs.refetch();
      }}
    >
      <GpsBanner />
      <Segmented<Day>
        value={day}
        onChange={setDay}
        options={[
          { value: 'today', label: t('search.today') },
          { value: 'tomorrow', label: t('search.tomorrow') },
        ]}
        testID="day"
      />

      {loading && <LoadingView />}
      {failure !== null && !loading && (
        <MessageView
          icon="cloud-offline-outline"
          tone="danger"
          title={errorMessage(failure, t)}
          actionLabel={t('common.retry')}
          onAction={() => {
            void trips.refetch();
            void jobs.refetch();
          }}
        />
      )}
      {empty && failure === null && (
        <MessageView
          icon="calendar-outline"
          title={t('driver.today.empty')}
          message={t('driver.today.emptyHint')}
        />
      )}

      {(trips.data ?? []).map((trip) => (
        <TripRow key={trip.id} trip={trip} />
      ))}
      {dayJobs.map((job) => (
        <JobRow key={job.bookingId} job={job} />
      ))}
    </Screen>
  );
}

function TripRow({ trip }: { trip: TripListItem }) {
  const { t, i18n } = useTranslation();
  const departs = formatTime(trip.departureUtc, i18n.language);
  return (
    <Card
      onPress={() => router.push({ pathname: '/trip/[tripId]', params: { tripId: trip.id } })}
      accessibilityLabel={`${departs} ${trip.routeName}`}
      testID={`trip-${trip.id}`}
    >
      <View style={styles.header}>
        <Text variant="title">{departs}</Text>
        <Badge label={tripStatusLabel(trip.status, t)} tone={tripStatusTone(trip.status)} />
      </View>
      <Text variant="label">{trip.routeName}</Text>
      <View style={styles.meta}>
        <Meta
          icon="bus-outline"
          text={`${tripTypeLabel(trip.tripType, t)} · ${trip.vehicleRegistration ?? ''}`}
        />
        <Meta icon="people-outline" text={t('driver.today.seats', { count: trip.totalSeats })} />
      </View>
      {trip.driverName !== undefined && trip.driverName !== null && (
        <Meta icon="person-outline" text={trip.driverName} />
      )}
      {trip.status === TripStatus.InProgress && (
        <Text variant="caption">{t('driver.today.tapToManage')}</Text>
      )}
    </Card>
  );
}

function JobRow({ job }: { job: HireJob }) {
  const { t, i18n } = useTranslation();
  const pickup = formatTime(job.pickupAtUtc, i18n.language);
  return (
    <Card
      onPress={() => router.push({ pathname: '/job/[bookingId]', params: { bookingId: job.bookingId } })}
      accessibilityLabel={`${pickup} ${job.pickupAddress}`}
      testID={`job-${job.bookingId}`}
    >
      <View style={styles.header}>
        <Text variant="title">{pickup}</Text>
        <Badge label={jobStatusLabel(job.jobStatus, t)} tone={jobStatusTone(job.jobStatus)} />
      </View>
      <Text variant="label">{tripTypeLabel(job.tripType, t)}</Text>
      <Meta icon="location-outline" text={job.pickupAddress} />
      <Meta icon="flag-outline" text={job.dropAddress} />
      <View style={styles.meta}>
        <Meta icon="people-outline" text={t('driver.job.passengers', { count: job.passengerCount })} />
        <Meta icon="cash-outline" text={formatMoney(job.price, i18n.language, job.currency)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
});
