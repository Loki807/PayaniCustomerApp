import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { radius, spacing, toneColors, type Tone } from './theme';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const palette = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.background }]}>
      <Text variant="caption" color={palette.foreground} style={styles.text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  text: { fontWeight: '600' },
});
