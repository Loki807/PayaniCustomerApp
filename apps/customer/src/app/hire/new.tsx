import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { StopType, TransferDirection, TripType, unwrap, VehicleType, type TransferOption } from '@payani/api';
import { displayPhone } from '@payani/core';
import {
  Button,
  Card,
  Chip,
  colors,
  OptionList,
  Screen,
  Segmented,
  spacing,
  Stepper,
  Text,
  TextField,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { DateStrip } from '@/components/DateStrip';
import { SignInPrompt } from '@/components/SignInPrompt';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
import {
  earliestPickup,
  hireFormProblem,
  toHireRequest,
  withAirportAddresses,
  type HireForm,
} from '@/lib/hire';
import { vehicleTypeLabel } from '@/lib/labels';
import { queryKeys } from '@/lib/query';
import { useSession } from '@/stores/session';

type HireType = HireForm['tripType'];

/** A private van hire or airport transfer request: operators send quotes, or a fixed airport price books at once. */
export default function NewHireScreen() {
  const { t } = useTranslation();
  const signedIn = useSession((state) => state.status === 'signedIn');
  if (!signedIn) {
    return <SignInPrompt message={t('hire.signInMessage')} />;
  }
  return <HireRequestForm />;
}

function HireRequestForm() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const user = useSession((state) => state.user);
  const first = earliestPickup();
  const [form, setForm] = useState<HireForm>({
    tripType: TripType.AirportTransfer,
    direction: TransferDirection.FromAirport,
    airportStopId: null,
    airportName: null,
    transferRate: null,
    pickupAddress: '',
    dropAddress: '',
    isoDate: first.isoDate,
    hour: first.hour,
    minute: first.minute,
    passengerCount: 1,
    luggageCount: 1,
    vehicleType: VehicleType.Car,
    needsAirConditioning: true,
    flightNumber: '',
    notes: '',
    contactName: user?.fullName ?? '',
    contactPhone: user ? displayPhone(user.phoneNumber) : '',
  });
  const [pickingTime, setPickingTime] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (changes: Partial<HireForm>) => setForm((current) => ({ ...current, ...changes }));
  const airport = form.tripType === TripType.AirportTransfer;

  const airports = useQuery({
    queryKey: queryKeys.airports(i18n.language),
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/stops', {
          params: { query: { type: StopType.Airport, lang: i18n.language } },
        }),
      ),
    enabled: airport,
    staleTime: 60 * 60_000,
  });
  const rates = useQuery({
    queryKey: queryKeys.transfers(form.airportStopId ?? '', form.passengerCount, i18n.language),
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/transfers', {
          params: {
            query: {
              airportStopId: form.airportStopId!,
              passengers: form.passengerCount,
              lang: i18n.language,
            },
          },
        }),
      ),
    enabled: airport && form.airportStopId !== null,
  });

  const create = useMutation({
    mutationFn: (values: HireForm) =>
      unwrap(api.booking.POST('/api/booking/hire-requests', { body: toHireRequest(values) })),
    onSuccess: (request) => {
      void queryClient.invalidateQueries({ queryKey: ['hire-requests'] });
      queryClient.setQueryData(queryKeys.hireRequest(request.id), request);
      router.replace({ pathname: '/hire/[requestId]', params: { requestId: request.id } });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    const values = withAirportAddresses(form);
    const problem = hireFormProblem(values);
    if (problem !== null) {
      setError(t(problem));
      return;
    }
    setError(null);
    create.mutate(values);
  }

  function onTimePicked(event: DateTimePickerEvent, date?: Date) {
    setPickingTime(Platform.OS === 'ios' && event.type !== 'dismissed' && event.type !== 'set');
    if (event.type === 'set' && date) {
      // The clock time picked is taken as Sri Lanka time, whatever the phone's own time zone.
      update({ hour: date.getHours(), minute: date.getMinutes() });
      setPickingTime(false);
    }
  }

  const time = `${String(form.hour).padStart(2, '0')}:${String(form.minute).padStart(2, '0')}`;
  const fixed = rates.data ?? [];

  return (
    <Screen
      footer={
        <>
          {error !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" testID="hire-error">
              {error}
            </Text>
          )}
          <Button
            title={form.transferRate ? t('hire.bookFixed') : t('hire.askQuotes')}
            icon="send"
            onPress={submit}
            loading={create.isPending}
            testID="send-request"
          />
        </>
      }
    >
      <Segmented<HireType>
        value={form.tripType}
        onChange={(tripType) => update({ tripType, transferRate: null })}
        options={[
          { value: TripType.AirportTransfer, label: t('tripType.airport') },
          { value: TripType.PrivateHire, label: t('tripType.privateHire') },
        ]}
        testID="hire-type"
      />

      {airport && (
        <Card>
          <Segmented<TransferDirection>
            value={form.direction}
            onChange={(direction) => update({ direction })}
            options={[
              { value: TransferDirection.FromAirport, label: t('hire.fromAirport') },
              { value: TransferDirection.ToAirport, label: t('hire.toAirport') },
            ]}
            testID="direction"
          />
          <Text variant="label">{t('hire.airport')}</Text>
          {airports.data?.length === 0 && <Text muted>{t('hire.noAirports')}</Text>}
          {airports.error && <Text color={colors.danger}>{errorMessage(airports.error, t)}</Text>}
          <View style={styles.chips}>
            {airports.data?.map((stop) => (
              <Chip
                key={stop.id}
                label={stop.airportCode ? `${stop.name} (${stop.airportCode})` : stop.name}
                selected={stop.id === form.airportStopId}
                onPress={() => update({ airportStopId: stop.id, airportName: stop.name, transferRate: null })}
                testID={`airport-${stop.code}`}
              />
            ))}
          </View>
          <TextField
            label={t('hire.flight')}
            value={form.flightNumber}
            onChangeText={(flightNumber) => update({ flightNumber })}
            autoCapitalize="characters"
            maxLength={10}
            placeholder="UL 225"
            testID="flight"
          />
        </Card>
      )}

      <Card>
        {!(airport && form.direction === TransferDirection.FromAirport) && (
          <TextField
            label={t('hire.pickup')}
            value={form.pickupAddress}
            onChangeText={(pickupAddress) => update({ pickupAddress })}
            placeholder={t('hire.addressHint')}
            testID="pickup"
          />
        )}
        {!(airport && form.direction === TransferDirection.ToAirport) && (
          <TextField
            label={t('hire.drop')}
            value={form.dropAddress}
            onChangeText={(dropAddress) => update({ dropAddress })}
            placeholder={t('hire.addressHint')}
            testID="drop"
          />
        )}
        <Text variant="label">{t('hire.date')}</Text>
        <DateStrip value={form.isoDate} onChange={(isoDate) => update({ isoDate })} />
        <View style={styles.timeRow}>
          <Text>{t('hire.time')}</Text>
          <Chip
            icon="time-outline"
            label={time}
            selected
            onPress={() => setPickingTime(true)}
            testID="time"
          />
        </View>
        {pickingTime && (
          <DateTimePicker
            value={new Date(2000, 0, 1, form.hour, form.minute)}
            mode="time"
            minuteInterval={5}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={onTimePicked}
          />
        )}
        <Text variant="caption">{t('hire.leadTime')}</Text>
      </Card>

      <Card>
        <Stepper
          label={t('hire.passengers')}
          value={form.passengerCount}
          min={1}
          max={60}
          onChange={(passengerCount) => update({ passengerCount, transferRate: null })}
          testID="passengers"
        />
        <Stepper
          label={t('hire.luggage')}
          value={form.luggageCount}
          min={0}
          max={60}
          onChange={(luggageCount) => update({ luggageCount })}
          testID="luggage"
        />
      </Card>

      {airport && form.airportStopId !== null && fixed.length > 0 && (
        <Card>
          <Text variant="label">{t('hire.fixedTitle')}</Text>
          <Text variant="small" muted>
            {t('hire.fixedIntro')}
          </Text>
          <OptionList<string | null>
            testID="fixed-rate"
            value={form.transferRate?.id ?? null}
            onChange={(id) => update({ transferRate: fixed.find((rate) => rate.id === id) ?? null })}
            options={[
              { value: null, label: t('hire.askOperators'), detail: t('hire.askOperatorsDetail') },
              ...fixed.map((rate: TransferOption) => ({
                value: rate.id,
                label: `${formatMoney(rate.price, i18n.language, rate.currency)} · ${rate.destination}`,
                detail: [
                  rate.operatorName,
                  vehicleTypeLabel(rate.vehicleType, t),
                  t('hire.upTo', { count: rate.maxPassengers }),
                  rate.hasAirConditioning ? 'A/C' : null,
                ]
                  .filter((part) => part !== null)
                  .join(' · '),
              })),
            ]}
          />
        </Card>
      )}

      {form.transferRate === null && (
        <Card>
          <Text variant="label">{t('hire.vehicle')}</Text>
          <Segmented<VehicleType>
            value={form.vehicleType}
            onChange={(vehicleType) => update({ vehicleType })}
            options={[
              { value: VehicleType.Car, label: t('vehicle.car') },
              { value: VehicleType.Van, label: t('vehicle.van') },
              { value: VehicleType.Bus, label: t('vehicle.bus') },
            ]}
            testID="vehicle-type"
          />
          <View style={styles.timeRow}>
            <Text>{t('hire.airConditioning')}</Text>
            <Switch
              value={form.needsAirConditioning}
              onValueChange={(needsAirConditioning) => update({ needsAirConditioning })}
              trackColor={{ true: colors.primary }}
              accessibilityLabel={t('hire.airConditioning')}
            />
          </View>
        </Card>
      )}

      <Card>
        <Text variant="label">{t('hire.contact')}</Text>
        <TextField
          label={t('checkout.fullName')}
          value={form.contactName}
          onChangeText={(contactName) => update({ contactName })}
          autoCapitalize="words"
          testID="contact-name"
        />
        <TextField
          label={t('auth.mobile')}
          value={form.contactPhone}
          onChangeText={(contactPhone) => update({ contactPhone })}
          keyboardType="phone-pad"
          testID="contact-phone"
        />
        <TextField
          label={t('hire.notes')}
          value={form.notes}
          onChangeText={(notes) => update({ notes })}
          multiline
          maxLength={500}
          placeholder={t('hire.notesHint')}
          testID="notes"
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
});
