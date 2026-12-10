import { QuoteStatus, unwrap } from '@payani/api';
import { errorMessage, formatDateTime, formatMoney, vehicleTypeLabel } from '@payani/core';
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
  Segmented,
  spacing,
  Text,
  TextField,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { matchesAsk, parsePrice, quotableVehicles, requestTitle } from '@/lib/hire';
import { queryKeys } from '@/lib/query';

const validityOptions = [2, 6, 24] as const;
type Validity = (typeof validityOptions)[number];

/** One open request: what the customer wants, and the owner's quote (send, or withdraw). */
export default function RequestScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [validHours, setValidHours] = useState<Validity>(6);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const requests = useQuery({
    queryKey: queryKeys.requests,
    queryFn: () => unwrap(api.booking.GET('/api/booking/fleet/hire-requests')),
  });
  const fleet = useQuery({
    queryKey: queryKeys.fleet,
    queryFn: () => unwrap(api.trip.GET('/api/trip/owner/fleet')),
    staleTime: 5 * 60_000,
  });
  const request = requests.data?.find((candidate) => candidate.id === requestId);

  const send = useMutation({
    mutationFn: (body: { vehicleId: string; price: number }) =>
      unwrap(
        api.booking.POST('/api/booking/fleet/hire-requests/{requestId}/quotes', {
          params: { path: { requestId } },
          body: { ...body, validHours, message: message.trim() || null },
        }),
      ),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.requests });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const withdraw = useMutation({
    mutationFn: (quoteId: string) =>
      unwrap(
        api.booking.POST('/api/booking/fleet/quotes/{quoteId}/withdraw', { params: { path: { quoteId } } }),
      ),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.requests });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  if (requests.isPending) {
    return <LoadingView />;
  }
  if (requests.error || request === undefined) {
    return (
      <MessageView
        icon="pricetags-outline"
        title={requests.error ? errorMessage(requests.error, t) : t('driver.request.gone')}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }

  const vehicles = quotableVehicles(fleet.data?.vehicles ?? [], request);
  const chosen = vehicles.find((vehicle) => vehicle.vehicleId === vehicleId) ?? vehicles[0];
  const amount = parsePrice(price);
  const myQuote = request.myQuote?.status === QuoteStatus.Offered ? request.myQuote : undefined;

  function submit() {
    if (chosen === undefined) {
      setError(t('driver.request.noVehicle'));
      return;
    }
    if (amount === null) {
      setError(t('driver.request.priceInvalid'));
      return;
    }
    send.mutate({ vehicleId: chosen.vehicleId, price: amount });
  }

  return (
    <Screen
      footer={
        <>
          {error !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" testID="quote-error">
              {error}
            </Text>
          )}
          {myQuote ? (
            <Button
              variant="danger"
              title={t('driver.request.withdraw')}
              onPress={() => withdraw.mutate(myQuote.id)}
              loading={withdraw.isPending}
              testID="withdraw"
            />
          ) : (
            <Button
              title={t('driver.request.send')}
              icon="send"
              onPress={submit}
              loading={send.isPending}
              disabled={fleet.isPending}
              testID="send-quote"
            />
          )}
        </>
      }
    >
      <Card>
        <Text variant="title">{requestTitle(request, t)}</Text>
        <Row label={t('driver.job.pickupAt')} value={formatDateTime(request.pickupAtUtc, i18n.language)} />
        <Row label={t('driver.job.pickup')} value={request.pickupAddress} />
        <Row label={t('driver.job.drop')} value={request.dropAddress} />
        <Row label={t('driver.job.passengersLabel')} value={String(request.passengerCount)} />
        <Row label={t('driver.job.luggage')} value={String(request.luggageCount)} />
        <Row
          label={t('driver.request.vehicleAsked')}
          value={`${vehicleTypeLabel(request.vehicleType, t)}${request.needsAirConditioning ? ' · A/C' : ''}`}
        />
        {request.flightNumber ? (
          <Row label={t('driver.job.flightLabel')} value={request.flightNumber} />
        ) : null}
        {request.notes ? (
          <Text variant="small" muted>
            {request.notes}
          </Text>
        ) : null}
        <Text variant="caption">
          {t('driver.request.closes', { time: formatDateTime(request.expiresAt, i18n.language) })} ·{' '}
          {t('driver.requests.offers', { count: request.quoteCount })}
        </Text>
      </Card>

      {myQuote ? (
        <Card testID="my-quote">
          <View style={styles.header}>
            <Text variant="label" style={styles.flex}>
              {t('driver.request.yourQuote')}
            </Text>
            <Badge tone="success" label={formatMoney(myQuote.price, i18n.language, myQuote.currency)} />
          </View>
          {myQuote.vehicleDescription ? <Text>{myQuote.vehicleDescription}</Text> : null}
          <Text variant="caption">
            {t('driver.request.validUntil', { time: formatDateTime(myQuote.validUntil, i18n.language) })}
          </Text>
          {myQuote.message ? (
            <Text variant="small" muted>
              {myQuote.message}
            </Text>
          ) : null}
        </Card>
      ) : (
        <Card>
          <Text variant="label">{t('driver.request.vehicle')}</Text>
          {fleet.isPending && <LoadingView />}
          {fleet.error && <Text color={colors.danger}>{errorMessage(fleet.error, t)}</Text>}
          {fleet.data && vehicles.length === 0 && <Text muted>{t('driver.request.noVehicle')}</Text>}
          {vehicles.length > 0 && chosen !== undefined && (
            <OptionList<string>
              testID="vehicle"
              value={chosen.vehicleId}
              onChange={setVehicleId}
              options={vehicles.map((vehicle) => ({
                value: vehicle.vehicleId,
                label: vehicle.registrationNumber,
                detail: [
                  vehicleTypeLabel(vehicle.vehicleType, t),
                  t('driver.today.seats', { count: vehicle.seatCount }),
                  vehicle.hasAirConditioning ? 'A/C' : null,
                  matchesAsk(vehicle, request) ? null : t('driver.request.notAsked'),
                ]
                  .filter((part) => part !== null)
                  .join(' · '),
              }))}
            />
          )}
          <TextField
            label={t('driver.request.price')}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="12500"
            testID="price"
          />
          <Text variant="label">{t('driver.request.validFor')}</Text>
          <Segmented<Validity>
            value={validHours}
            onChange={setValidHours}
            options={validityOptions.map((hours) => ({
              value: hours,
              label: t('driver.request.hours', { count: hours }),
            }))}
          />
          <TextField
            label={t('driver.request.message')}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={500}
            testID="quote-message"
          />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
