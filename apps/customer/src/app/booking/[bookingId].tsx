import Ionicons from '@expo/vector-icons/Ionicons';
import { BookingStatus, PaymentMethod, PaymentState, unwrap, type BookingResponse } from '@payani/api';
import { useCountdown } from '@payani/core';
import {
  Badge,
  Button,
  Card,
  Chip,
  colors,
  Divider,
  LoadingView,
  MessageView,
  radius,
  Row,
  Screen,
  spacing,
  Text,
  TextField,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { RatingInput } from '@/components/RatingInput';
import { RefundRules } from '@/components/RefundRules';
import { TicketCard } from '@/components/TicketCard';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatCountdown, formatDateTime, formatMoney } from '@/lib/format';
import { canTrackLive } from '@/lib/hire';
import {
  bookingStatusLabel,
  bookingStatusTone,
  paymentMethodLabel,
  paymentStateLabel,
  paymentStateTone,
} from '@/lib/labels';
import { displayPhone } from '@/lib/phone';
import { queryKeys } from '@/lib/query';

/** Waiting for PayHere's confirmation polls every few seconds for up to two minutes. */
const confirmationPollMs = 3000;
const confirmationWindowMs = 120_000;

export default function BookingScreen() {
  const { t, i18n } = useTranslation();
  const { bookingId, fresh } = useLocalSearchParams<{ bookingId: string; fresh?: string }>();
  // Right after paying, watch for PayHere's confirmation for a while; afterwards pull-to-refresh is enough.
  const [watching, setWatching] = useState(fresh === '1');
  useEffect(() => {
    if (!watching) return;
    const timer = setTimeout(() => setWatching(false), confirmationWindowMs);
    return () => clearTimeout(timer);
  }, [watching]);

  const booking = useQuery({
    queryKey: queryKeys.booking(bookingId),
    queryFn: () =>
      unwrap(api.booking.GET('/api/booking/bookings/{bookingId}', { params: { path: { bookingId } } })),
    refetchInterval: (query) =>
      watching && query.state.data?.status === BookingStatus.Pending ? confirmationPollMs : false,
  });

  if (booking.isPending) {
    return <LoadingView />;
  }
  if (booking.isError) {
    return (
      <MessageView
        tone="danger"
        title={errorMessage(booking.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void booking.refetch()}
      />
    );
  }

  const data = booking.data;
  const live = data.status === BookingStatus.Confirmed || data.status === BookingStatus.Completed;
  const awaitingPayment =
    data.status === BookingStatus.Pending && data.paymentMethod === PaymentMethod.PayHere;
  const waitingForConfirmation = awaitingPayment && watching;

  return (
    <Screen refreshing={booking.isRefetching} onRefresh={() => void booking.refetch()}>
      {fresh === '1' && live && (
        <Banner
          icon="checkmark-circle"
          tone="success"
          title={t('booking.confirmedTitle')}
          message={t('booking.confirmedMessage')}
        />
      )}
      {waitingForConfirmation && (
        <Banner
          icon="hourglass-outline"
          tone="warning"
          title={t('booking.waitingTitle')}
          message={t('booking.waitingMessage')}
        />
      )}
      {awaitingPayment && !waitingForConfirmation && <PayLater booking={data} />}

      <Card>
        <View style={styles.header}>
          <Text variant="title" selectable style={styles.flex}>
            {data.reference}
          </Text>
          <Badge label={bookingStatusLabel(data.status, t)} tone={bookingStatusTone(data.status)} />
        </View>
        <Text variant="label">
          {data.fromStopName} → {data.toStopName}
        </Text>
        <Text variant="small" muted>
          {[data.operatorName, data.routeName].filter(Boolean).join(' · ')}
        </Text>
        <Row label={t('booking.departs')} value={formatDateTime(data.departureUtc, i18n.language)} strong />
        {data.arrivalUtc ? (
          <Row label={t('booking.arrives')} value={formatDateTime(data.arrivalUtc, i18n.language)} />
        ) : null}
        <Row
          label={t('booking.pickup')}
          value={data.pickupPointName ?? t('booking.atStop', { stop: data.fromStopName ?? '' })}
        />
        <Row
          label={t('booking.drop')}
          value={data.dropPointName ?? t('booking.atStop', { stop: data.toStopName ?? '' })}
        />
      </Card>

      {canTrackLive(data) && (
        <Button
          title={t('live.track')}
          icon="navigate-outline"
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/live/[tripId]',
              params: { tripId: data.tripId, label: data.operatorName ?? data.reference },
            })
          }
          testID="track-live"
        />
      )}

      <View style={styles.section}>
        <Text variant="title">{t('booking.tickets')}</Text>
        {data.passengers.map((passenger) => (
          <TicketCard key={passenger.id} passenger={passenger} showQr={live} />
        ))}
      </View>

      <Card>
        <View style={styles.header}>
          <Text variant="label" style={styles.flex}>
            {paymentMethodLabel(data.paymentMethod, t)}
          </Text>
          <Badge label={paymentStateLabel(data.paymentState, t)} tone={paymentStateTone(data.paymentState)} />
        </View>
        <Row
          label={t('checkout.fares', { count: data.passengers.length })}
          value={formatMoney(data.seatSubtotal, i18n.language, data.currency)}
        />
        {data.bookingFee > 0 && (
          <Row
            label={t('checkout.bookingFee')}
            value={formatMoney(data.bookingFee, i18n.language, data.currency)}
          />
        )}
        {data.discountAmount > 0 && (
          <Row
            label={t('booking.discount', { code: data.promoCode ?? '' })}
            value={`− ${formatMoney(data.discountAmount, i18n.language, data.currency)}`}
          />
        )}
        <Row
          label={t('checkout.total')}
          value={formatMoney(data.totalAmount, i18n.language, data.currency)}
          strong
        />
        {data.refundAmount > 0 && (
          <Row
            label={t('booking.refunded')}
            value={formatMoney(data.refundAmount, i18n.language, data.currency)}
            strong
          />
        )}
        {data.paymentState === PaymentState.CashDue && <Text variant="caption">{t('booking.cashNote')}</Text>}
        <Divider />
        <Text variant="caption">
          {t('booking.contact', { name: data.contactName, phone: displayPhone(data.contactPhone) })}
          {data.isForSomeoneElse ? ` · ${t('booking.forSomeoneElse')}` : ''}
        </Text>
      </Card>

      {data.status === BookingStatus.Cancelled && (
        <Card>
          <Text variant="label">
            {t('booking.cancelledOn', {
              date: data.cancelledAt ? formatDateTime(data.cancelledAt, i18n.language) : '',
            })}
          </Text>
          {data.cancellationReason ? <Text variant="small">{data.cancellationReason}</Text> : null}
          {data.refundAmount > 0 && <Text variant="caption">{t('booking.refundNote')}</Text>}
        </Card>
      )}

      {(data.review || data.canReview) && <Review booking={data} />}

      {(data.status === BookingStatus.Pending || data.status === BookingStatus.Confirmed) && (
        <>
          <Card>
            <Text variant="label">{t('trip.refundPolicy')}</Text>
            <RefundRules rules={data.refundRules} />
          </Card>
          <Cancel booking={data} />
        </>
      )}
    </Screen>
  );
}

function Banner({
  icon,
  tone,
  title,
  message,
}: {
  icon: 'checkmark-circle' | 'hourglass-outline';
  tone: 'success' | 'warning';
  title: string;
  message: string;
}) {
  const color = tone === 'success' ? colors.primaryDark : colors.warning;
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: tone === 'success' ? colors.primarySoft : colors.warningSoft },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={icon} size={28} color={color} />
      <View style={styles.flex}>
        <Text variant="label" color={color}>
          {title}
        </Text>
        <Text variant="small">{message}</Text>
      </View>
    </View>
  );
}

function PayLater({ booking }: { booking: BookingResponse }) {
  const { t } = useTranslation();
  const deadline = booking.holdExpiresAtUtc ? Date.parse(booking.holdExpiresAtUtc) : null;
  const secondsLeft = useCountdown(deadline);
  if (secondsLeft === 0) {
    return (
      <Banner
        icon="hourglass-outline"
        tone="warning"
        title={t('booking.unpaidTitle')}
        message={t('booking.unpaidExpired')}
      />
    );
  }
  return (
    <Card>
      <Text variant="label">{t('booking.unpaidTitle')}</Text>
      <Text variant="small">{t('booking.unpaidMessage', { time: formatCountdown(secondsLeft) })}</Text>
      <Button
        title={t('booking.payNow')}
        icon="card-outline"
        onPress={() => router.push({ pathname: '/pay/[bookingId]', params: { bookingId: booking.id } })}
      />
    </Card>
  );
}

function Cancel({ booking }: { booking: BookingResponse }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const reasons = [t('cancel.reasonPlans'), t('cancel.reasonOtherTrip'), t('cancel.reasonMistake')];
  const [reason, setReason] = useState<string>('');

  const quote = useQuery({
    queryKey: queryKeys.cancellationQuote(booking.id),
    enabled: open,
    staleTime: 0,
    queryFn: () =>
      unwrap(
        api.booking.GET('/api/booking/bookings/{bookingId}/cancellation-quote', {
          params: { path: { bookingId: booking.id } },
        }),
      ),
  });

  const cancel = useMutation({
    mutationFn: () =>
      unwrap(
        api.booking.POST('/api/booking/bookings/{bookingId}/cancel', {
          params: { path: { bookingId: booking.id } },
          body: { reason: reason.trim() },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.booking(booking.id), updated);
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <Button
        variant="danger"
        icon="close-circle-outline"
        title={t('cancel.button')}
        onPress={() => setOpen(true)}
        testID="cancel-booking"
      />
    );
  }

  return (
    <Card>
      <Text variant="title">{t('cancel.title')}</Text>
      {quote.isPending ? (
        <LoadingView />
      ) : quote.isError ? (
        <Text color={colors.danger}>{errorMessage(quote.error, t)}</Text>
      ) : !quote.data.canCancel ? (
        <Text color={colors.danger}>{quote.data.reason ?? t('cancel.notPossible')}</Text>
      ) : (
        <>
          <Text testID="refund-preview">
            {booking.status === BookingStatus.Pending || quote.data.paidAmount === 0
              ? t('cancel.nothingPaid')
              : t('cancel.refundPreview', {
                  refund: formatMoney(quote.data.refundAmount, i18n.language, quote.data.currency),
                  paid: formatMoney(quote.data.paidAmount, i18n.language, quote.data.currency),
                })}
          </Text>
          <View style={styles.chips}>
            {reasons.map((item) => (
              <Chip key={item} label={item} selected={reason === item} onPress={() => setReason(item)} />
            ))}
          </View>
          <TextField label={t('cancel.reason')} value={reason} onChangeText={setReason} maxLength={300} />
          {cancel.isError && <Text color={colors.danger}>{errorMessage(cancel.error, t)}</Text>}
          <Button
            variant="danger"
            title={t('cancel.confirm')}
            disabled={reason.trim().length < 3}
            loading={cancel.isPending}
            onPress={() => cancel.mutate()}
            testID="confirm-cancel"
          />
        </>
      )}
      <Button variant="ghost" title={t('cancel.keep')} onPress={() => setOpen(false)} />
    </Card>
  );
}

function Review({ booking }: { booking: BookingResponse }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  const send = useMutation({
    mutationFn: () =>
      unwrap(
        api.booking.POST('/api/booking/bookings/{bookingId}/review', {
          params: { path: { bookingId: booking.id } },
          body: { rating, comment: comment.trim() === '' ? null : comment.trim() },
        }),
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.booking(booking.id) }),
  });

  if (booking.review) {
    return (
      <Card>
        <Text variant="label">{t('review.yours')}</Text>
        <RatingInput value={booking.review.rating} readOnly />
        {booking.review.comment ? <Text variant="small">{booking.review.comment}</Text> : null}
        {booking.review.ownerReply ? (
          <Text variant="caption">{t('review.reply', { reply: booking.review.ownerReply })}</Text>
        ) : null}
      </Card>
    );
  }

  return (
    <Card>
      <Text variant="title">{t('review.title')}</Text>
      <RatingInput value={rating} onChange={setRating} />
      <TextField
        label={t('review.comment')}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={1000}
      />
      {send.isError && <Text color={colors.danger}>{errorMessage(send.error, t)}</Text>}
      <Button
        title={t('review.send')}
        disabled={rating === 0}
        loading={send.isPending}
        onPress={() => send.mutate()}
        testID="send-review"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  section: { gap: spacing.md },
  banner: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
