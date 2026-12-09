import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius, spacing, Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatCountdown } from '@/lib/format';

/** "Seats held for 9:41": turns red in the last minute. */
export function HoldBanner({ secondsLeft }: { secondsLeft: number }) {
  const { t } = useTranslation();
  const urgent = secondsLeft <= 60;
  return (
    <View
      style={[styles.banner, urgent && styles.urgent]}
      accessibilityRole="timer"
      accessibilityLabel={t('checkout.holdA11y', { minutes: Math.ceil(secondsLeft / 60) })}
      testID="hold-banner"
    >
      <Ionicons name="time-outline" size={20} color={urgent ? colors.danger : colors.warning} />
      <Text variant="label" color={urgent ? colors.danger : colors.warning} style={styles.text}>
        {t('checkout.heldFor', { time: formatCountdown(secondsLeft) })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  urgent: { backgroundColor: colors.dangerSoft },
  text: { flex: 1 },
});
