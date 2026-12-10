import {
  HireRequestStatus,
  PaymentMethod,
  TransferDirection,
  TripType,
  unwrap,
  type HireQuoteResponse,
  type HireRequestResponse,
} from '@payani/api';
import {
  Badge,
  Button,
  Card,
  colors,
  LoadingView,
  MessageView,
  OptionList,
  Row,
  Screen,
  spacing,
  Text,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { cashAllowed } from '@/lib/checkout-form';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatMoney } from '@/lib/format';
import { hireStatusLabel, hireStatusTone, isRequestOpen, openQuotes } from '@/lib/hire';
import { tripTypeLabel, vehicleTypeLabel } from '@/lib/labels';
import { queryKeys } from '@/lib/query';

/** A hire request: what was asked, the quotes that came in, and accepting one. */
export default function HireRequestScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const request = useQuery({
    queryKey: queryKeys.hireRequest(requestId),
    queryFn: () =>
      unwrap(api.booking.GET('/api/booking/hire-requests/{requestId}', { params: { path: { requestId } } })),
    // New quotes arrive while the customer waits on this screen.
    refetchInterval: (query) => (query.state.data && isRequestOpen(query.state.data.status) ? 15_000 : false),
  });
  const options = useQuery({
    queryKey: queryKeys.paymentOptions,
    queryFn: () => unwrap(api.booking.GET('/api/booking/payment-options')),
  });

  const cancel = useMutation({
    mutationFn: () =>
      unwrap(
        api.booking.POST('/api/booking/hire-requests/{requestId}/cancel', {
          params: { path: { requestId } },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.hireRequest(requestId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.hireRequests });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const accept = useMutation({
    mutationFn: ({ quoteId, paymentMethod }: { quoteId: string; paymentMethod: PaymentMethod }) =>
      unwrap(
        api.booking.POST('/api/booking/hire-requests/{requestId}/quotes/{quoteId}/accept', {
          params: { path: { requestId, quoteId } },
          body: { paymentMethod },
        }),
      ),
    onSuccess: (booking) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.hireRequests });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.setQueryData(queryKeys.booking(booking.id), booking);
      if (booking.paymentMethod === PaymentMethod.PayHere && booking.totalAmount > 0) {
        router.replace({ pathname: '/pay/[bookingId]', params: { bookingId: booking.id } });
      } else {
        router.replace({ pathname: '/booking/[bookingId]', params: { bookingId: booking.id, fresh: '1' } });
      }
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  if (request.isPending) {
    return <LoadingView />;
  }
  if (request.error) {
    return (
      <MessageView
        tone="danger"
        icon="alert-circle-outline"
        title={errorMessage(request.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void request.refetch()}
      />
    );
  }

  const item = request.data;
  const open = isRequestOpen(item.status);
  const quotes = openQuotes(item.quotes);

  function confirmCancel() {
    Alert.alert(t('hire.cancelTitle'), t('hire.cancelMessage'), [
      { text: t('common.back'), style: 'cancel' },
      { text: t('hire.cancelRequest'), style: 'destructive', onPress: () => cancel.mutate() },
    ]);
  }

  return (
    <Screen
      refreshing={request.isRefetching}
      onRefresh={() => void request.refetch()}
      footer={
        error !== null || open ? (
          <>
            {error !== null && (
              <Text
                variant="small"
                color={colors.danger}
                accessibilityLiveRegion="polite"
                testID="hire-error"
              >
                {error}
              </Text>
            )}
            {open && (
              <Button
                variant="danger"
                title={t('hire.cancelRequest')}
                onPress={confirmCancel}
                loading={cancel.isPending}
                testID="cancel-request"
              />
            )}
          </>
        ) : undefined
      }
    >
      <Summary request={item} />

      {item.status === HireRequestStatus.Accepted && item.bookingId && (
        <Button
          title={t('hire.viewBooking')}
          icon="ticket-outline"
          onPress={() =>
            router.replace({ pathname: '/booking/[bookingId]', params: { bookingId: item.bookingId! } })
          }
        />
      )}

      {open && (
        <>
          <Text variant="title">{t('hire.quotesTitle')}</Text>
          {quotes.length === 0 ? (
            <Card>
              <Text>{t('hire.waiting')}</Text>
              <Text variant="small" muted>
                {t('hire.waitingHint', { time: formatDateTime(item.expiresAt, i18n.language) })}
              </Text>
            </Card>
          ) : (
            quotes.map((quote) => (
              <QuoteCard
                key={quote.id}
                quote={quote}
                cardOn={options.data?.cardEnabled ?? true}
                cashOn={options.data ? cashAllowed(options.data, quote.price) : false}
                busy={accept.isPending}
                onAccept={(paymentMethod) => accept.mutate({ quoteId: quote.id, paymentMethod })}
              />
            ))
          )}
        </>
      )}
    </Screen>
  );
}

function Summary({ request }: { request: HireRequestResponse }) {
  const { t, i18n } = useTranslation();
  const direction =
    request.direction === TransferDirection.FromAirport
      ? t('hire.fromAirport')
      : request.direction === TransferDirection.ToAirport
        ? t('hire.toAirport')
        : null;
  return (
    <Card>
      <View style={styles.header}>
        <Text variant="title" style={styles.flex}>
          {tripTypeLabel(request.tripType, t)}
          {request.tripType === TripType.AirportTransfer && direction !== null ? ` · ${direction}` : ''}
        </Text>
        <Badge label={hireStatusLabel(request.status, t)} tone={hireStatusTone(request.status)} />
      </View>
      <Row label={t('hire.pickupAt')} value={formatDateTime(request.pickupAtUtc, i18n.language)} />
      <Row label={t('hire.pickup')} value={request.pickupAddress} />
      <Row label={t('hire.drop')} value={request.dropAddress} />
      <Row label={t('hire.passengers')} value={String(request.passengerCount)} />
      <Row label={t('hire.luggage')} value={String(request.luggageCount)} />
      <Row
        label={t('hire.vehicle')}
        value={`${vehicleTypeLabel(request.vehicleType, t)}${request.needsAirConditioning ? ' · A/C' : ''}`}
      />
      {request.flightNumber ? <Row label={t('hire.flight')} value={request.flightNumber} /> : null}
    </Card>
  );
}

function QuoteCard({
  quote,
  cardOn,
  cashOn,
  busy,
  onAccept,
}: {
  quote: HireQuoteResponse;
  cardOn: boolean;
  cashOn: boolean;
  busy: boolean;
  onAccept: (method: PaymentMethod) => void;
}) {
  const { t, i18n } = useTranslation();
  const [method, setMethod] = useState<PaymentMethod>(
    cardOn ? PaymentMethod.PayHere : PaymentMethod.CashToDriver,
  );
  const methods = [
    ...(cardOn ? [{ value: PaymentMethod.PayHere, label: t('payment.methodCard') }] : []),
    ...(cashOn ? [{ value: PaymentMethod.CashToDriver, label: t('payment.methodCash') }] : []),
  ];
  const chosen = methods.some((option) => option.value === method) ? method : methods[0]?.value;

  return (
    <Card testID={`quote-${quote.id}`}>
      <View style={styles.header}>
        <Text variant="label" style={styles.flex}>
          {quote.operatorName}
        </Text>
        <Text variant="title" color={colors.primaryDark}>
          {formatMoney(quote.price, i18n.language, quote.currency)}
        </Text>
      </View>
      {quote.isFixedPrice && <Badge tone="success" label={t('hire.fixedPrice')} />}
      {quote.vehicleDescription ? <Text variant="small">{quote.vehicleDescription}</Text> : null}
      {quote.message ? (
        <Text variant="small" muted>
          “{quote.message}”
        </Text>
      ) : null}
      <Text variant="caption">
        {t('hire.validUntil', { time: formatDateTime(quote.validUntil, i18n.language) })}
      </Text>
      {methods.length > 1 && chosen !== undefined && (
        <OptionList<PaymentMethod> value={chosen} onChange={setMethod} options={methods} />
      )}
      {chosen === undefined ? (
        <Text variant="small" color={colors.danger}>
          {t('hire.noPayment')}
        </Text>
      ) : (
        <Button
          title={chosen === PaymentMethod.PayHere ? t('hire.acceptPay') : t('hire.acceptCash')}
          onPress={() => onAccept(chosen)}
          disabled={busy}
          testID={`accept-${quote.id}`}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
