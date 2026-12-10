import Ionicons from '@expo/vector-icons/Ionicons';
import { TripType, unwrap } from '@payani/api';
import { Badge, Button, Card, colors, LoadingView, MessageView, Row, spacing, Text } from '@payani/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { RefundRules } from '@/components/RefundRules';
import { Screen } from '@/components/Screen';
import { SeatMap } from '@/components/SeatMap';
import { api } from '@/lib/api';
import { errorMessage, isApiError } from '@/lib/errors';
import { formatDateTime, formatMoney, formatTime } from '@/lib/format';
import { tripTypeLabel, vehicleTypeLabel } from '@/lib/labels';
import { queryKeys } from '@/lib/query';
import { stillFree, toggleSeat } from '@/lib/seat-map';
import { useCheckout } from '@/stores/checkout';
import { useSession } from '@/stores/session';

/** Most seats in one booking; the Booking Service enforces the same limit. */
const maxSeats = 10;

export default function TripScreen() {
  const { t, i18n } = useTranslation();
  const { tripId, fromStopId, toStopId } = useLocalSearchParams<{
    tripId: string;
    fromStopId?: string;
    toStopId?: string;
  }>();
  const signedIn = useSession((state) => state.status === 'signedIn');
  const startCheckout = useCheckout((state) => state.start);
  const [selected, setSelected] = useState<string[]>([]);
  const [seatCount, setSeatCount] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const from = fromStopId ?? '';
  const to = toStopId ?? '';

  const trip = useQuery({
    queryKey: queryKeys.trip(tripId, i18n.language),
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/trips/{tripId}', {
          params: { path: { tripId }, query: { lang: i18n.language } },
        }),
      ),
  });
  const quote = useQuery({
    queryKey: queryKeys.quote(tripId, from, to, i18n.language),
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/trips/{tripId}/quote', {
          params: {
            path: { tripId },
            query: {
              fromStopId: fromStopId || undefined,
              toStopId: toStopId || undefined,
              lang: i18n.language,
            },
          },
        }),
      ),
  });
  const seats = useQuery({
    queryKey: queryKeys.seats(tripId, from, to),
    refetchInterval: 20_000,
    queryFn: () =>
      unwrap(
        api.booking.GET('/api/booking/trips/{tripId}/seats', {
          params: {
            path: { tripId },
            query: { fromStopId: fromStopId || undefined, toStopId: toStopId || undefined },
          },
        }),
      ),
  });

  // Someone else may take a picked seat while the customer is choosing.
  const [checkedSeats, setCheckedSeats] = useState(seats.data);
  if (seats.data && seats.data !== checkedSeats) {
    setCheckedSeats(seats.data);
    setSelected((current) => stillFree(current, seats.data.seats));
  }

  const hold = useMutation({
    mutationFn: () => {
      const byCount = quote.data?.tripType === TripType.SharedVan;
      return unwrap(
        api.booking.POST('/api/booking/holds', {
          params: { query: { lang: i18n.language } },
          body: {
            tripId,
            fromStopId: fromStopId || null,
            toStopId: toStopId || null,
            seatNumbers: byCount ? null : selected,
            seatCount: byCount ? seatCount : null,
          },
        }),
      );
    },
    onSuccess: (held) => {
      setError(null);
      startCheckout(held, quote.data!);
      router.push('/checkout');
    },
    onError: (failure) => {
      setError(errorMessage(failure, t));
      if (isApiError(failure, 'hold.seats_taken') || isApiError(failure, 'hold.not_enough_seats')) {
        void seats.refetch();
      }
    },
  });

  if (trip.isPending || quote.isPending || seats.isPending) {
    return <LoadingView />;
  }
  const failed = trip.error ?? quote.error ?? seats.error;
  if (failed || !trip.data || !quote.data || !seats.data) {
    return (
      <MessageView
        tone="danger"
        icon="alert-circle-outline"
        title={errorMessage(failed, t)}
        actionLabel={t('common.retry')}
        onAction={() => {
          void trip.refetch();
          void quote.refetch();
          void seats.refetch();
        }}
      />
    );
  }

  const detail = trip.data;
  const segment = quote.data;
  const byCount = segment.tripType === TripType.SharedVan;
  const count = byCount ? seatCount : selected.length;
  const perSeat = segment.fare + segment.bookingFeePerSeat;
  const total = perSeat * count;
  const available = seats.data.availableSeats;

  function continueToCheckout() {
    if (!signedIn) {
      router.push('/sign-in');
      return;
    }
    hold.mutate();
  }

  return (
    <Screen
      refreshing={seats.isRefetching}
      onRefresh={() => void seats.refetch()}
      footer={
        <>
          {error !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <View style={styles.footerRow}>
            <View style={styles.footerText}>
              <Text variant="caption">
                {byCount
                  ? t('trip.seatsCount', { count })
                  : count > 0
                    ? t('trip.seatsPicked', { seats: selected.join(', ') })
                    : t('trip.pickSeats')}
              </Text>
              <Text variant="title">{formatMoney(total, i18n.language, segment.currency)}</Text>
            </View>
            <Button
              title={signedIn ? t('trip.continue') : t('trip.signInToBook')}
              onPress={continueToCheckout}
              disabled={count === 0 || !segment.isBookable}
              loading={hold.isPending}
              testID="hold"
            />
          </View>
        </>
      }
    >
      <Card>
        <View style={styles.header}>
          <Text variant="title" style={styles.flex}>
            {segment.operatorName}
          </Text>
          <Badge label={tripTypeLabel(segment.tripType, t)} tone="info" />
        </View>
        <Text variant="small" muted>
          {segment.routeName}
        </Text>
        <Row label={segment.from.name} value={formatDateTime(segment.departureUtc, i18n.language)} strong />
        <Row label={segment.to.name} value={formatDateTime(segment.arrivalUtc, i18n.language)} strong />
        <View style={styles.badges}>
          <Badge label={vehicleTypeLabel(segment.vehicleType, t)} />
          <Badge
            label={detail.hasAirConditioning ? t('results.ac') : t('results.nonAc')}
            tone={detail.hasAirConditioning ? 'info' : 'neutral'}
          />
          {detail.vehicleRegistration ? <Badge label={detail.vehicleRegistration} /> : null}
        </View>
        {detail.notes ? <Text variant="small">{detail.notes}</Text> : null}
        {!segment.isBookable && <Text color={colors.danger}>{t('trip.closed')}</Text>}
      </Card>

      <Card>
        <Row
          label={t('trip.farePerSeat')}
          value={formatMoney(segment.fare, i18n.language, segment.currency)}
        />
        {segment.bookingFeePerSeat > 0 && (
          <Row
            label={t('trip.feePerSeat')}
            value={formatMoney(segment.bookingFeePerSeat, i18n.language, segment.currency)}
          />
        )}
        <Row label={t('trip.seatsLeft')} value={String(available)} />
      </Card>

      {byCount ? (
        <Card>
          <Text variant="label">{t('trip.howManySeats')}</Text>
          <View style={styles.stepper}>
            <Button
              compact
              variant="secondary"
              icon="remove"
              title={t('trip.fewer')}
              disabled={seatCount <= 1}
              onPress={() => setSeatCount(seatCount - 1)}
            />
            <Text variant="heading" accessibilityLiveRegion="polite">
              {seatCount}
            </Text>
            <Button
              compact
              variant="secondary"
              icon="add"
              title={t('trip.more')}
              disabled={seatCount >= Math.min(maxSeats, available)}
              onPress={() => setSeatCount(seatCount + 1)}
            />
          </View>
          <Text variant="caption">{t('trip.vanSeatsHint')}</Text>
        </Card>
      ) : (
        <View style={styles.mapBlock}>
          <Text variant="label">{t('trip.chooseSeats', { max: maxSeats })}</Text>
          <SeatMap
            layout={detail.seatLayout}
            states={seats.data.seats}
            selected={selected}
            onToggle={(seat, view) => {
              const next = toggleSeat(selected, seat, view, maxSeats);
              if (next.length === selected.length && !selected.includes(seat)) {
                setError(t('trip.maxSeats', { max: maxSeats }));
              } else {
                setError(null);
              }
              setSelected(next);
            }}
          />
        </View>
      )}

      <Card>
        <View style={styles.header}>
          <Ionicons name="return-down-back-outline" size={20} color={colors.textMuted} />
          <Text variant="label" style={styles.flex}>
            {t('trip.refundPolicy')}
          </Text>
        </View>
        <RefundRules rules={segment.refundRules} />
      </Card>

      {detail.stops.length > 2 && (
        <Card>
          <Text variant="label">{t('trip.stops')}</Text>
          {detail.stops.map((stop) => (
            <Row key={stop.sequence} label={stop.stop.name} value={formatTime(stop.timeUtc, i18n.language)} />
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  footerText: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mapBlock: { gap: spacing.sm },
});
