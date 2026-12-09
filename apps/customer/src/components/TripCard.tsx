import Ionicons from '@expo/vector-icons/Ionicons';
import type { TripSearchResult } from '@payani/api';
import { Badge, Card, colors, spacing, Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney, formatTime, splitDuration } from '@/lib/format';
import { vehicleTypeLabel } from '@/lib/labels';

export function TripCard({ trip, onPress }: { trip: TripSearchResult; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const duration = splitDuration(trip.durationMinutes);
  const departs = formatTime(trip.departureUtc, i18n.language);
  const arrives = formatTime(trip.arrivalUtc, i18n.language);
  const price = formatMoney(trip.fare, i18n.language, trip.currency);

  return (
    <Card
      onPress={onPress}
      testID={`trip-${trip.tripId}`}
      accessibilityLabel={t('results.cardLabel', { operator: trip.operatorName, departs, arrives, price })}
    >
      <View style={styles.header}>
        <Text variant="label" style={styles.operator} numberOfLines={1}>
          {trip.operatorName}
        </Text>
        <Text variant="title" color={colors.primaryDark}>
          {price}
        </Text>
      </View>
      <View style={styles.times}>
        <View>
          <Text variant="title">{departs}</Text>
          <Text variant="caption" numberOfLines={1}>
            {trip.from.name}
          </Text>
        </View>
        <View style={styles.duration}>
          <Text variant="caption">
            {t('results.duration', { hours: duration.hours, minutes: duration.minutes })}
          </Text>
          <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />
        </View>
        <View style={styles.end}>
          <Text variant="title">{arrives}</Text>
          <Text variant="caption" numberOfLines={1}>
            {trip.to.name}
          </Text>
        </View>
      </View>
      <View style={styles.badges}>
        <Badge label={vehicleTypeLabel(trip.vehicleType, t)} />
        <Badge
          label={trip.hasAirConditioning ? t('results.ac') : t('results.nonAc')}
          tone={trip.hasAirConditioning ? 'info' : 'neutral'}
        />
        {trip.bookingFeePerSeat > 0 && (
          <Text variant="caption">
            {t('results.fee', { fee: formatMoney(trip.bookingFeePerSeat, i18n.language, trip.currency) })}
          </Text>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  operator: { flex: 1 },
  times: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  duration: { alignItems: 'center', gap: 2 },
  end: { alignItems: 'flex-end' },
  badges: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
});
