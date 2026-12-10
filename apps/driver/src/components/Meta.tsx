import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, spacing, Text } from '@payani/ui';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

/** A small icon + text line, for addresses, counts and times on cards. */
export function Meta({ icon, text }: { icon: ComponentProps<typeof Ionicons>['name']; text: string }) {
  return (
    <View style={styles.item}>
      <Ionicons name={icon} size={16} color={colors.textMuted} />
      <Text variant="small" muted numberOfLines={2} style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  text: { flexShrink: 1 },
});
