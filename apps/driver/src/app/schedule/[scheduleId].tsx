import { TripStatus, unwrap, type ScheduleResponse, type TripListItem } from '@payani/api';
import {
  addDays,
  colomboToday,
  errorMessage,
  formatDateTime,
  formatMoney,
  splitDuration,
} from '@payani/core';
import {
  Button,
  Card,
  Chip,
  colors,
  Divider,
  LoadingView,
  MessageView,
  OptionList,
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
import { Alert, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { parsePrice } from '@/lib/hire';
import { queryKeys } from '@/lib/query';
import {
  dayLabel,
  hasDay,
  parseDuration,
  parseTime,
  scheduleErrors,
  shortTime,
  toggleDay,
  tripTypeForVehicle,
  weekDays,
  type ScheduleField,
  type ScheduleFormValues,
} from '@/lib/schedules';

/** Create a regular departure, or change one: time, days, price, A/C and default driver; plus its next trips. */
export default function ScheduleScreen() {
  const { scheduleId } = useLocalSearchParams<{ scheduleId: string }>();
  const { t } = useTranslation();
  const creating = scheduleId === 'new';
  const schedule = useQuery({
    queryKey: queryKeys.schedule(scheduleId),
    queryFn: () =>
      unwrap(api.trip.GET('/api/trip/owner/schedules/{scheduleId}', { params: { path: { scheduleId } } })),
    enabled: !creating,
  });

  if (!creating && schedule.isPending) {
    return <LoadingView />;
  }
  if (!creating && schedule.error) {
    return (
      <MessageView
        icon="calendar-outline"
        tone="danger"
        title={errorMessage(schedule.error, t)}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }
  return <ScheduleEditor schedule={creating ? null : (schedule.data ?? null)} />;
}

function initialValues(schedule: ScheduleResponse | null): ScheduleFormValues {
  const duration = splitDuration(schedule?.durationMinutes ?? 0);
  return {
    routeId: schedule?.routeId ?? null,
    vehicleId: schedule?.vehicleId ?? null,
    seatLayoutId: schedule?.seatLayoutId ?? null,
    departure: schedule ? shortTime(schedule.departureTimeLocal) : '',
    hours: schedule ? String(duration.hours) : '',
    minutes: schedule ? String(duration.minutes) : '',
    days: schedule?.days ?? 127,
    validFrom: schedule?.validFrom ?? addDays(colomboToday(), 1),
    validTo: schedule?.validTo ?? '',
    price: schedule ? String(schedule.seatPrice) : '',
    hasAirConditioning: schedule?.hasAirConditioning ?? true,
    driverId: schedule?.defaultDriverId ?? null,
  };
}

function ScheduleEditor({ schedule }: { schedule: ScheduleResponse | null }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const creating = schedule === null;
  const [values, setValues] = useState(() => initialValues(schedule));
  const [shown, setShown] = useState<Partial<Record<ScheduleField, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<ScheduleFormValues>) => setValues((current) => ({ ...current, ...patch }));
  const set = (field: ScheduleField) => (text: string) => update({ [field]: text });
  const fieldError = (field: ScheduleField) => (shown[field] ? t(shown[field]) : undefined);

  const fleet = useQuery({
    queryKey: queryKeys.fleet,
    queryFn: () => unwrap(api.trip.GET('/api/trip/owner/fleet')),
  });
  const routes = useQuery({
    queryKey: queryKeys.routes,
    queryFn: () => unwrap(api.trip.GET('/api/trip/routes')),
    enabled: creating,
    staleTime: 10 * 60_000,
  });
  const layouts = useQuery({
    queryKey: queryKeys.seatLayouts,
    queryFn: () => unwrap(api.trip.GET('/api/trip/owner/seat-layouts')),
    enabled: creating,
    staleTime: 10 * 60_000,
  });

  const vehicles = (fleet.data?.vehicles ?? []).filter(
    (vehicle) => vehicle.isActive && tripTypeForVehicle(vehicle.vehicleType) !== null,
  );
  const vehicle = vehicles.find((candidate) => candidate.vehicleId === values.vehicleId);
  const layoutOptions = (layouts.data ?? []).filter(
    (layout) =>
      vehicle !== undefined &&
      layout.vehicleType === vehicle.vehicleType &&
      layout.seatCount <= vehicle.seatCount,
  );

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.schedules });
    if (schedule) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.schedule(schedule.id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.scheduleTrips(schedule.id) });
    }
  };

  const save = useMutation({
    mutationFn: () => {
      const common = {
        departureTimeLocal: parseTime(values.departure)!,
        durationMinutes: parseDuration(values.hours, values.minutes)!,
        days: values.days as ScheduleResponse['days'],
        validTo: values.validTo.trim() || null,
        seatPrice: parsePrice(values.price)!,
        hasAirConditioning: values.hasAirConditioning,
        defaultDriverId: values.driverId,
      };
      if (schedule) {
        return unwrap(
          api.trip.PUT('/api/trip/owner/schedules/{scheduleId}', {
            params: { path: { scheduleId: schedule.id } },
            body: common,
          }),
        );
      }
      return unwrap(
        api.trip.POST('/api/trip/owner/schedules', {
          body: {
            ...common,
            routeId: values.routeId!,
            vehicleId: values.vehicleId!,
            seatLayoutId: values.seatLayoutId!,
            tripType: tripTypeForVehicle(vehicle!.vehicleType)!,
            validFrom: values.validFrom,
          },
        }),
      );
    },
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const deactivate = useMutation({
    mutationFn: () =>
      unwrap(
        api.trip.POST('/api/trip/owner/schedules/{scheduleId}/deactivate', {
          params: { path: { scheduleId: schedule!.id } },
        }),
      ),
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    const errors = scheduleErrors(values, creating, parsePrice);
    setShown(errors);
    if (Object.keys(errors).length === 0) {
      setError(null);
      save.mutate();
    }
  }

  function confirmDeactivate() {
    Alert.alert(t('driver.schedules.deactivateTitle'), t('driver.schedules.deactivateMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('driver.schedules.deactivate'), style: 'destructive', onPress: () => deactivate.mutate() },
    ]);
  }

  if (fleet.isPending || (creating && (routes.isPending || layouts.isPending))) {
    return <LoadingView />;
  }

  return (
    <Screen
      footer={
        <>
          {error !== null && (
            <Text
              variant="small"
              color={colors.danger}
              accessibilityLiveRegion="polite"
              testID="schedule-error"
            >
              {error}
            </Text>
          )}
          <Button
            title={creating ? t('driver.schedules.create') : t('common.save')}
            onPress={submit}
            loading={save.isPending}
            testID="schedule-save"
          />
        </>
      }
    >
      {creating ? (
        <>
          <Card>
            <Text variant="label">{t('driver.schedules.route')}</Text>
            <OptionList<string | null>
              testID="schedule-route"
              value={values.routeId}
              onChange={(routeId) => {
                const route = routes.data?.find((candidate) => candidate.id === routeId);
                const duration = splitDuration(route?.estimatedDurationMinutes ?? 0);
                update({
                  routeId,
                  hours: values.hours || String(duration.hours),
                  minutes: values.minutes || String(duration.minutes),
                });
              }}
              options={(routes.data ?? []).map((route) => ({
                value: route.id,
                label: route.name,
                detail: t('driver.schedules.routeDetail', { km: Math.round(route.distanceKm) }),
              }))}
            />
            {fieldError('routeId') && <FieldError text={fieldError('routeId')!} />}
          </Card>
          <Card>
            <Text variant="label">{t('driver.trip.vehicle')}</Text>
            {vehicles.length === 0 ? (
              <Text variant="small" muted>
                {t('driver.schedules.noVehicles')}
              </Text>
            ) : (
              <OptionList<string | null>
                testID="schedule-vehicle"
                value={values.vehicleId}
                onChange={(vehicleId) => {
                  const chosen = vehicles.find((candidate) => candidate.vehicleId === vehicleId);
                  update({
                    vehicleId,
                    seatLayoutId: null,
                    hasAirConditioning: chosen?.hasAirConditioning ?? values.hasAirConditioning,
                  });
                }}
                options={vehicles.map((candidate) => ({
                  value: candidate.vehicleId,
                  label: candidate.registrationNumber,
                  detail: t('driver.vehicles.seats', { count: candidate.seatCount }),
                }))}
              />
            )}
            {fieldError('vehicleId') && <FieldError text={fieldError('vehicleId')!} />}
          </Card>
          {vehicle !== undefined && (
            <Card>
              <Text variant="label">{t('driver.schedules.layout')}</Text>
              {layoutOptions.length === 0 ? (
                <Text variant="small" muted>
                  {t('driver.schedules.noLayouts')}
                </Text>
              ) : (
                <OptionList<string | null>
                  testID="schedule-layout"
                  value={values.seatLayoutId}
                  onChange={(seatLayoutId) => update({ seatLayoutId })}
                  options={layoutOptions.map((layout) => ({
                    value: layout.id,
                    label: layout.name,
                    detail: t('driver.vehicles.seats', { count: layout.seatCount }),
                  }))}
                />
              )}
              {fieldError('seatLayoutId') && <FieldError text={fieldError('seatLayoutId')!} />}
            </Card>
          )}
        </>
      ) : (
        <Card>
          <Text variant="title">{schedule.routeName}</Text>
          <Row label={t('driver.trip.vehicle')} value={schedule.vehicleRegistration ?? ''} />
          <Row label={t('driver.schedules.layout')} value={schedule.seatLayoutName} />
          <Row label={t('driver.schedules.validFrom')} value={schedule.validFrom} />
          {!schedule.isActive && <Text color={colors.danger}>{t('driver.schedules.inactiveNote')}</Text>}
        </Card>
      )}

      <Card>
        <View style={styles.row}>
          <View style={styles.half}>
            <TextField
              label={t('driver.schedules.departure')}
              value={values.departure}
              onChangeText={set('departure')}
              error={fieldError('departure')}
              placeholder="06:30"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              testID="schedule-time"
            />
          </View>
          <View style={styles.half}>
            <TextField
              label={t('driver.schedules.price')}
              value={values.price}
              onChangeText={set('price')}
              error={fieldError('price')}
              keyboardType="decimal-pad"
              maxLength={9}
              testID="schedule-price"
            />
          </View>
        </View>
        <View style={styles.row}>
          <View style={styles.half}>
            <TextField
              label={t('driver.schedules.hours')}
              value={values.hours}
              onChangeText={set('hours')}
              error={fieldError('hours')}
              keyboardType="number-pad"
              maxLength={2}
              testID="schedule-hours"
            />
          </View>
          <View style={styles.half}>
            <TextField
              label={t('driver.schedules.minutes')}
              value={values.minutes}
              onChangeText={set('minutes')}
              keyboardType="number-pad"
              maxLength={2}
              testID="schedule-minutes"
            />
          </View>
        </View>
        <Text variant="label">{t('driver.schedules.days')}</Text>
        <View style={styles.chips}>
          {weekDays.map((day) => (
            <Chip
              key={day}
              label={dayLabel(day, t)}
              selected={hasDay(values.days, day)}
              onPress={() => update({ days: toggleDay(values.days, day) })}
              testID={`day-${day}`}
            />
          ))}
        </View>
        {fieldError('days') && <FieldError text={fieldError('days')!} />}
        <Chip
          label={t('driver.vehicles.ac')}
          icon={values.hasAirConditioning ? 'snow' : 'snow-outline'}
          selected={values.hasAirConditioning}
          onPress={() => update({ hasAirConditioning: !values.hasAirConditioning })}
          testID="schedule-ac"
        />
        <View style={styles.row}>
          {creating && (
            <View style={styles.half}>
              <TextField
                label={t('driver.schedules.validFrom')}
                value={values.validFrom}
                onChangeText={set('validFrom')}
                error={fieldError('validFrom')}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
                testID="schedule-from"
              />
            </View>
          )}
          <View style={styles.half}>
            <TextField
              label={t('driver.schedules.validTo')}
              hint={t('driver.schedules.validToHint')}
              value={values.validTo}
              onChangeText={set('validTo')}
              error={fieldError('validTo')}
              placeholder="2027-12-31"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              testID="schedule-to"
            />
          </View>
        </View>
      </Card>

      <Card>
        <Text variant="label">{t('driver.schedules.defaultDriver')}</Text>
        <OptionList<string | null>
          testID="schedule-driver"
          value={values.driverId}
          onChange={(driverId) => update({ driverId })}
          options={[
            { value: null, label: t('driver.schedules.noDriver') },
            ...(fleet.data?.drivers ?? []).map((driver) => ({
              value: driver.driverId,
              label: driver.fullName,
            })),
          ]}
        />
      </Card>

      {!creating && (
        <Text variant="small" muted>
          {t('driver.schedules.changesFromNow')}
        </Text>
      )}

      {schedule !== null && schedule.isActive && (
        <>
          <UpcomingTrips scheduleId={schedule.id} language={i18n.language} />
          <Button
            variant="danger"
            icon="pause-circle-outline"
            title={t('driver.schedules.deactivate')}
            onPress={confirmDeactivate}
            loading={deactivate.isPending}
            testID="schedule-deactivate"
          />
        </>
      )}
    </Screen>
  );
}

/** The next two weeks of trips from this schedule, each with its own seat price. */
function UpcomingTrips({ scheduleId, language }: { scheduleId: string; language: string }) {
  const { t } = useTranslation();
  const today = colomboToday();
  const trips = useQuery({
    queryKey: queryKeys.scheduleTrips(scheduleId),
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/owner/trips', {
          params: { query: { scheduleId, fromDate: today, toDate: addDays(today, 14), pageSize: 50 } },
        }),
      ),
  });
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <Card>
      <Text variant="title">{t('driver.schedules.nextTrips')}</Text>
      {trips.isPending && <Text muted>{t('common.loading')}</Text>}
      {trips.error && <Text color={colors.danger}>{errorMessage(trips.error, t)}</Text>}
      {trips.data?.items.length === 0 && (
        <Text variant="small" muted>
          {t('driver.schedules.noTrips')}
        </Text>
      )}
      {trips.data?.items.map((trip, index) => (
        <View key={trip.id} style={styles.trip}>
          {index > 0 && <Divider />}
          <View style={styles.tripRow}>
            <View style={styles.flex}>
              <Text variant="label">{formatDateTime(trip.departureUtc, language)}</Text>
              <Text variant="small" muted>
                {trip.status === TripStatus.Cancelled
                  ? t('driver.status.cancelled')
                  : formatMoney(trip.seatPrice, language)}
              </Text>
            </View>
            {trip.status === TripStatus.Scheduled && editing !== trip.id && (
              <Button
                variant="ghost"
                compact
                title={t('driver.schedules.changePrice')}
                onPress={() => setEditing(trip.id)}
                testID={`price-${trip.id}`}
              />
            )}
          </View>
          {editing === trip.id && (
            <TripPriceEditor trip={trip} scheduleId={scheduleId} onDone={() => setEditing(null)} />
          )}
        </View>
      ))}
    </Card>
  );
}

function TripPriceEditor({
  trip,
  scheduleId,
  onDone,
}: {
  trip: TripListItem;
  scheduleId: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [price, setPrice] = useState(String(trip.seatPrice));
  const [error, setError] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: (seatPrice: number) =>
      unwrap(
        api.trip.POST('/api/trip/owner/trips/{tripId}/price', {
          params: { path: { tripId: trip.id } },
          body: { seatPrice },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.scheduleTrips(scheduleId) });
      onDone();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    const amount = parsePrice(price);
    if (amount === null || amount > 100_000) {
      setError(t('driver.schedules.priceInvalid'));
      return;
    }
    change.mutate(amount);
  }

  return (
    <View style={styles.editor}>
      <TextField
        label={t('driver.schedules.tripPrice')}
        hint={t('driver.schedules.tripPriceHint')}
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        error={error ?? undefined}
        testID={`trip-price-${trip.id}`}
      />
      <View style={styles.row}>
        <Button variant="secondary" compact title={t('common.cancel')} onPress={onDone} style={styles.half} />
        <Button
          compact
          title={t('common.save')}
          onPress={submit}
          loading={change.isPending}
          style={styles.half}
          testID={`trip-price-save-${trip.id}`}
        />
      </View>
    </View>
  );
}

function FieldError({ text }: { text: string }) {
  return (
    <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  trip: { gap: spacing.sm },
  tripRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  editor: { gap: spacing.sm },
});
