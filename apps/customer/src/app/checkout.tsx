import { zodResolver } from '@hookform/resolvers/zod';
import { PassengerGender, PaymentMethod, unwrap, type SavedPassengerResponse } from '@payani/api';
import {
  Button,
  Card,
  Chip,
  colors,
  Divider,
  MessageView,
  Row,
  Segmented,
  spacing,
  Text,
  TextField,
} from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { HoldBanner } from '@/components/HoldBanner';
import { OptionList } from '@/components/OptionList';
import { Screen } from '@/components/Screen';
import { api } from '@/lib/api';
import { cashAllowed, checkoutSchema, toBookingRequest, type CheckoutForm } from '@/lib/checkout-form';
import { errorMessage, isApiError } from '@/lib/errors';
import { formatDateTime, formatMoney } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import { queryKeys } from '@/lib/query';
import { useCountdown } from '@/lib/use-countdown';
import { useCheckout } from '@/stores/checkout';
import { useSession } from '@/stores/session';

export default function CheckoutScreen() {
  const { t } = useTranslation();
  const active = useCheckout((state) => state.active);
  if (!active) {
    return (
      <MessageView
        icon="time-outline"
        title={t('checkout.noHold')}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }
  return <CheckoutBody key={active.hold.holdId} />;
}

function CheckoutBody() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const { hold, quote, deadline } = useCheckout((state) => state.active)!;
  const clear = useCheckout((state) => state.clear);
  const user = useSession((state) => state.user);
  const secondsLeft = useCountdown(deadline);
  const finished = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const ladiesOnly = useMemo(
    () => new Set(quote.seats.filter((seat) => seat.ladiesOnly).map((seat) => seat.seatNumber)),
    [quote.seats],
  );
  const total = hold.price.total;

  const options = useQuery({
    queryKey: queryKeys.paymentOptions,
    queryFn: () => unwrap(api.booking.GET('/api/booking/payment-options')),
  });
  const saved = useQuery({
    queryKey: queryKeys.passengers,
    queryFn: () => unwrap(api.identity.GET('/api/identity/me/passengers')),
  });

  const cardOn = options.data?.cardEnabled ?? true;
  const cashOn = options.data ? cashAllowed(options.data, total) : false;

  const form = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema(ladiesOnly)),
    defaultValues: {
      passengers: hold.seatNumbers.map((seat, index) => ({
        seatNumber: seat,
        fullName: index === 0 ? (user?.fullName ?? '') : '',
        phoneNumber: index === 0 && user ? displayPhone(user.phoneNumber) : '',
        gender: ladiesOnly.has(seat) ? PassengerGender.Female : PassengerGender.Unspecified,
      })),
      contactName: user?.fullName ?? '',
      contactPhone: user ? displayPhone(user.phoneNumber) : '',
      contactEmail: user?.email ?? '',
      isForSomeoneElse: false,
      pickupPointId: null,
      dropPointId: null,
      promoCode: '',
      paymentMethod: PaymentMethod.PayHere,
    },
  });
  const passengers = useFieldArray({ control: form.control, name: 'passengers' });

  // Pick a method the admin allows once the options arrive.
  useEffect(() => {
    if (!options.data) return;
    const current = form.getValues('paymentMethod');
    if (current === PaymentMethod.PayHere && !cardOn && cashOn)
      form.setValue('paymentMethod', PaymentMethod.CashToDriver);
    if (current === PaymentMethod.CashToDriver && !cashOn && cardOn)
      form.setValue('paymentMethod', PaymentMethod.PayHere);
  }, [options.data, cardOn, cashOn, form]);

  // Going back without booking lets the seats go at once instead of after 10 minutes.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        if (!finished.current) {
          finished.current = true;
          void api.booking
            .DELETE('/api/booking/holds/{holdId}', { params: { path: { holdId: hold.holdId } } })
            .catch(() => undefined);
          clear();
          void queryClient.invalidateQueries({ queryKey: ['seats', hold.tripId] });
        }
      }),
    [navigation, hold.holdId, hold.tripId, clear, queryClient],
  );

  useEffect(() => {
    if (secondsLeft === 0 && !finished.current) {
      Alert.alert(t('checkout.expiredTitle'), t('checkout.expiredMessage'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
    }
  }, [secondsLeft, t]);

  const book = useMutation({
    mutationFn: (values: CheckoutForm) =>
      unwrap(api.booking.POST('/api/booking/bookings', { body: toBookingRequest(hold.holdId, values) })),
    onSuccess: (booking) => {
      finished.current = true;
      clear();
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.setQueryData(queryKeys.booking(booking.id), booking);
      if (booking.paymentMethod === PaymentMethod.PayHere && booking.totalAmount > 0) {
        router.replace({ pathname: '/pay/[bookingId]', params: { bookingId: booking.id } });
      } else {
        router.replace({ pathname: '/booking/[bookingId]', params: { bookingId: booking.id, fresh: '1' } });
      }
    },
    onError: (failure) => {
      if (isApiError(failure, 'hold.not_found')) {
        Alert.alert(t('checkout.expiredTitle'), t('checkout.expiredMessage'), [
          { text: t('common.ok'), onPress: () => router.back() },
        ]);
        return;
      }
      setSubmitError(errorMessage(failure, t));
    },
  });

  function fillFromSaved(index: number, person: SavedPassengerResponse) {
    form.setValue(`passengers.${index}.fullName`, person.fullName, { shouldValidate: true });
    form.setValue(`passengers.${index}.phoneNumber`, displayPhone(person.phoneNumber), {
      shouldValidate: true,
    });
    form.setValue(`passengers.${index}.gender`, person.gender, { shouldValidate: true });
  }

  const submit = form.handleSubmit(
    (values) => {
      setSubmitError(null);
      book.mutate(values);
    },
    () => setSubmitError(t('checkout.fixErrors')),
  );
  const method = useWatch({ control: form.control, name: 'paymentMethod' });
  const forSomeoneElse = useWatch({ control: form.control, name: 'isForSomeoneElse' });
  const message = (key: string | undefined) => (key ? t(key) : undefined);

  return (
    <Screen
      footer={
        <>
          {submitError !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite">
              {submitError}
            </Text>
          )}
          <Button
            title={
              method === PaymentMethod.CashToDriver
                ? t('checkout.bookCash')
                : t('checkout.pay', { amount: formatMoney(total, i18n.language, hold.price.currency) })
            }
            onPress={() => void submit()}
            loading={book.isPending}
            disabled={secondsLeft === 0 || (!cardOn && !cashOn)}
            testID="book"
          />
        </>
      }
    >
      <HoldBanner secondsLeft={secondsLeft} />

      <Card>
        <Text variant="label">
          {hold.price.fromStopName} → {hold.price.toStopName}
        </Text>
        <Text variant="small" muted>
          {quote.operatorName} · {formatDateTime(hold.price.departureUtc, i18n.language)}
        </Text>
        <Text variant="small">{t('checkout.seats', { seats: hold.seatNumbers.join(', ') })}</Text>
      </Card>

      {passengers.fields.map((field, index) => {
        const errors = form.formState.errors.passengers?.[index];
        return (
          <Card key={field.id}>
            <Text variant="title">
              {field.seatNumber
                ? t('checkout.passengerSeat', { number: index + 1, seat: field.seatNumber })
                : t('checkout.passenger', { number: index + 1 })}
            </Text>
            {field.seatNumber !== null && ladiesOnly.has(field.seatNumber) && (
              <Text variant="caption" color={colors.ladies}>
                {t('seats.ladiesOnlyNote')}
              </Text>
            )}
            {saved.data && saved.data.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {saved.data.map((person) => (
                  <Chip
                    key={person.id}
                    icon="person-outline"
                    label={person.fullName}
                    onPress={() => fillFromSaved(index, person)}
                  />
                ))}
              </ScrollView>
            )}
            <Controller
              control={form.control}
              name={`passengers.${index}.fullName`}
              render={({ field: input }) => (
                <TextField
                  label={t('checkout.fullName')}
                  value={input.value}
                  onChangeText={input.onChange}
                  onBlur={input.onBlur}
                  autoCapitalize="words"
                  autoComplete="name"
                  error={message(errors?.fullName?.message)}
                  testID={`passenger-${index}-name`}
                />
              )}
            />
            <Controller
              control={form.control}
              name={`passengers.${index}.phoneNumber`}
              render={({ field: input }) => (
                <TextField
                  label={t('checkout.mobile')}
                  value={input.value}
                  onChangeText={input.onChange}
                  onBlur={input.onBlur}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  placeholder="077 123 4567"
                  hint={t('checkout.mobileHint')}
                  error={message(errors?.phoneNumber?.message)}
                  testID={`passenger-${index}-phone`}
                />
              )}
            />
            <Controller
              control={form.control}
              name={`passengers.${index}.gender`}
              render={({ field: input }) => (
                <View style={styles.field}>
                  <Text variant="label">{t('checkout.gender')}</Text>
                  <Segmented<PassengerGender>
                    value={input.value}
                    onChange={input.onChange}
                    options={[
                      { value: PassengerGender.Female, label: t('gender.female') },
                      { value: PassengerGender.Male, label: t('gender.male') },
                      { value: PassengerGender.Unspecified, label: t('gender.unspecified') },
                    ]}
                  />
                  {errors?.gender?.message !== undefined && (
                    <Text variant="caption" color={colors.danger}>
                      {t(errors.gender.message)}
                    </Text>
                  )}
                </View>
              )}
            />
          </Card>
        );
      })}

      {(quote.from.points.length > 0 || quote.to.points.length > 0) && (
        <Card>
          {quote.from.points.length > 0 && (
            <Controller
              control={form.control}
              name="pickupPointId"
              render={({ field: input }) => (
                <View style={styles.field}>
                  <Text variant="label">{t('checkout.pickup', { stop: quote.from.name })}</Text>
                  <OptionList<string | null>
                    value={input.value}
                    onChange={input.onChange}
                    options={[
                      { value: null, label: t('checkout.atStop', { stop: quote.from.name }) },
                      ...quote.from.points.map((point) => ({
                        value: point.id,
                        label: point.name,
                        detail: point.landmark ?? undefined,
                      })),
                    ]}
                  />
                </View>
              )}
            />
          )}
          {quote.to.points.length > 0 && (
            <Controller
              control={form.control}
              name="dropPointId"
              render={({ field: input }) => (
                <View style={styles.field}>
                  <Text variant="label">{t('checkout.drop', { stop: quote.to.name })}</Text>
                  <OptionList<string | null>
                    value={input.value}
                    onChange={input.onChange}
                    options={[
                      { value: null, label: t('checkout.atStop', { stop: quote.to.name }) },
                      ...quote.to.points.map((point) => ({
                        value: point.id,
                        label: point.name,
                        detail: point.landmark ?? undefined,
                      })),
                    ]}
                  />
                </View>
              )}
            />
          )}
        </Card>
      )}

      <Card>
        <Text variant="title">{t('checkout.contact')}</Text>
        <Text variant="caption">{t('checkout.contactHint')}</Text>
        <Controller
          control={form.control}
          name="isForSomeoneElse"
          render={({ field: input }) => (
            <View style={styles.switchRow}>
              <Text style={styles.flex}>{t('checkout.forSomeoneElse')}</Text>
              <Switch
                value={input.value}
                onValueChange={input.onChange}
                accessibilityLabel={t('checkout.forSomeoneElse')}
                trackColor={{ true: colors.primary }}
              />
            </View>
          )}
        />
        {forSomeoneElse && <Text variant="caption">{t('checkout.forSomeoneElseHint')}</Text>}
        <Controller
          control={form.control}
          name="contactName"
          render={({ field: input }) => (
            <TextField
              label={t('checkout.contactName')}
              value={input.value}
              onChangeText={input.onChange}
              onBlur={input.onBlur}
              autoCapitalize="words"
              error={message(form.formState.errors.contactName?.message)}
            />
          )}
        />
        <Controller
          control={form.control}
          name="contactPhone"
          render={({ field: input }) => (
            <TextField
              label={t('checkout.contactPhone')}
              value={input.value}
              onChangeText={input.onChange}
              onBlur={input.onBlur}
              keyboardType="phone-pad"
              hint={t('checkout.contactPhoneHint')}
              error={message(form.formState.errors.contactPhone?.message)}
            />
          )}
        />
        <Controller
          control={form.control}
          name="contactEmail"
          render={({ field: input }) => (
            <TextField
              label={t('checkout.email')}
              value={input.value}
              onChangeText={input.onChange}
              onBlur={input.onBlur}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              error={message(form.formState.errors.contactEmail?.message)}
            />
          )}
        />
      </Card>

      <Card>
        <Text variant="title">{t('checkout.payment')}</Text>
        {!cardOn && !cashOn ? (
          <Text color={colors.danger}>{t('checkout.noPayment')}</Text>
        ) : (
          <Controller
            control={form.control}
            name="paymentMethod"
            render={({ field: input }) => (
              <OptionList<PaymentMethod>
                testID="payment-method"
                value={input.value}
                onChange={input.onChange}
                options={[
                  ...(cardOn
                    ? [
                        {
                          value: PaymentMethod.PayHere,
                          label: t('payment.methodCard'),
                          detail: t('checkout.cardDetail'),
                        },
                      ]
                    : []),
                  ...(cashOn
                    ? [
                        {
                          value: PaymentMethod.CashToDriver,
                          label: t('payment.methodCash'),
                          detail: t('checkout.cashDetail'),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          />
        )}
        {options.data?.cashEnabled && !cashOn && (
          <Text variant="caption">
            {t('checkout.cashOverLimit', {
              limit: formatMoney(options.data.cashLimitPerBooking, i18n.language),
            })}
          </Text>
        )}
        <Controller
          control={form.control}
          name="promoCode"
          render={({ field: input }) => (
            <TextField
              label={t('checkout.promo')}
              value={input.value}
              onChangeText={input.onChange}
              autoCapitalize="characters"
              autoCorrect={false}
              hint={t('checkout.promoHint')}
              error={message(form.formState.errors.promoCode?.message)}
            />
          )}
        />
        <Divider />
        <Row
          label={t('checkout.fares', { count: hold.seatNumbers.length })}
          value={formatMoney(hold.price.seatSubtotal, i18n.language, hold.price.currency)}
        />
        {hold.price.bookingFee > 0 && (
          <Row
            label={t('checkout.bookingFee')}
            value={formatMoney(hold.price.bookingFee, i18n.language, hold.price.currency)}
          />
        )}
        <Row
          label={t('checkout.total')}
          value={formatMoney(total, i18n.language, hold.price.currency)}
          strong
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: spacing.sm },
  field: { gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
