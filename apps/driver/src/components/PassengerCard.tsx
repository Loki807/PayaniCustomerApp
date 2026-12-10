import Ionicons from '@expo/vector-icons/Ionicons';
import { PassengerStatus, type ManifestPassenger } from '@payani/api';
import { displayPhone, formatMoney } from '@payani/core';
import { Badge, Button, Card, colors, spacing, Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { passengerStatusLabel, passengerStatusTone } from '@/lib/trip-status';

export interface PassengerCardProps {
  passenger: ManifestPassenger;
  currency: string;
  /** This row carries the booking's cash button (one per booking). */
  showCash: boolean;
  busy: boolean;
  onBoard: () => void;
  onNoShow: () => void;
  onCash: () => void;
}

/** One passenger on the list: who, where they get on and off, and what the driver can do for them. */
export function PassengerCard({
  passenger,
  currency,
  showCash,
  busy,
  onBoard,
  onNoShow,
  onCash,
}: PassengerCardProps) {
  const { t, i18n } = useTranslation();
  const where = passenger.pickupPointName ?? passenger.fromStopName ?? passenger.pickupAddress ?? '';
  return (
    <Card testID={`passenger-${passenger.passengerId}`}>
      <View style={styles.header}>
        <View style={styles.name}>
          <Text variant="label">{passenger.fullName}</Text>
          <Text variant="caption">
            {passenger.seatNumber ? t('driver.passengers.seat', { seat: passenger.seatNumber }) + ' · ' : ''}
            {passenger.bookingReference}
          </Text>
        </View>
        <Badge
          label={passengerStatusLabel(passenger.status, t)}
          tone={passengerStatusTone(passenger.status)}
        />
      </View>

      {where !== '' && (
        <Text variant="small" muted>
          {t('driver.passengers.route', { from: where, to: passenger.toStopName ?? '' })}
        </Text>
      )}
      {passenger.flightNumber ? (
        <Text variant="small" muted>
          {t('driver.job.flight', { flight: passenger.flightNumber })}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('driver.passengers.call', { name: passenger.fullName })}
        onPress={() => void Linking.openURL(`tel:${passenger.phoneNumber}`)}
        style={styles.phone}
      >
        <Ionicons name="call-outline" size={16} color={colors.primaryDark} />
        <Text variant="small" color={colors.primaryDark}>
          {displayPhone(passenger.phoneNumber)}
        </Text>
      </Pressable>

      {showCash && (
        <View style={styles.cash}>
          <Text variant="label" color={colors.warning}>
            {t('driver.passengers.cashDue', {
              amount: formatMoney(passenger.cashDue, i18n.language, currency),
            })}
          </Text>
          <Button
            compact
            variant="secondary"
            icon="cash-outline"
            title={t('driver.passengers.cashReceived')}
            onPress={onCash}
            disabled={busy}
            testID={`cash-${passenger.bookingId}`}
          />
        </View>
      )}

      {passenger.status === PassengerStatus.Booked && (
        <View style={styles.actions}>
          <Button
            compact
            icon="checkmark-circle-outline"
            title={t('driver.passengers.board')}
            onPress={onBoard}
            disabled={busy}
            style={styles.action}
            testID={`board-${passenger.passengerId}`}
          />
          <Button
            compact
            variant="danger"
            title={t('driver.passengers.markNoShow')}
            onPress={onNoShow}
            disabled={busy}
            style={styles.action}
            testID={`no-show-${passenger.passengerId}`}
          />
        </View>
      )}
      {passenger.status === PassengerStatus.NoShow && (
        <Button
          compact
          variant="secondary"
          title={t('driver.passengers.boardLate')}
          onPress={onBoard}
          disabled={busy}
          testID={`board-${passenger.passengerId}`}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  name: { flex: 1, gap: 2 },
  phone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  cash: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
});
