import Ionicons from '@expo/vector-icons/Ionicons';
import { formatTime } from '@payani/core';
import { colors, radius, spacing, Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useGps } from '@/lib/gps';

/** Shows whether the vehicle's position is being shared, and when it last reached Payani. */
export function GpsBanner({ tripId }: { tripId?: string }) {
  const { t, i18n } = useTranslation();
  const gps = useGps();
  if (gps.tripId === null || (tripId !== undefined && gps.tripId !== tripId)) {
    return null;
  }

  const last =
    gps.lastSentAt !== null
      ? t('driver.gps.lastSent', { time: formatTime(gps.lastSentAt, i18n.language) })
      : t('driver.gps.waiting');
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite" testID="gps-banner">
      <Ionicons name="navigate" size={20} color={colors.info} />
      <View style={styles.text}>
        <Text variant="label" color={colors.info}>
          {gps.mode === 'background' ? t('driver.gps.sharingBackground') : t('driver.gps.sharingForeground')}
        </Text>
        <Text variant="caption">
          {last}
          {gps.pending > 0 ? ` · ${t('driver.gps.pending', { count: gps.pending })}` : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.infoSoft,
  },
  text: { flex: 1, gap: 2 },
});
