import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { colors, spacing } from './theme';

/** A label on the left and a value on the right, for summaries such as amounts. */
export function Row({ label, value, strong = false }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text variant={strong ? 'label' : 'small'} muted={!strong} style={styles.label}>
        {label}
      </Text>
      {typeof value === 'string' ? (
        <Text variant={strong ? 'label' : 'small'} style={styles.value}>
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.md },
  label: { flexShrink: 1 },
  value: { textAlign: 'right', flexShrink: 1 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
    marginVertical: spacing.xs,
  },
});
