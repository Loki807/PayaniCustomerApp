import Ionicons from '@expo/vector-icons/Ionicons';
import { Badge, colors, spacing, Text, type Tone } from '@payani/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

export interface LinkRowProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  detail?: string;
  badge?: { label: string; tone: Tone };
  onPress: () => void;
  testID?: string;
}

/** A tappable row with an icon, a line or two and a chevron, for lists of things to open. */
export function LinkRow({ icon, title, detail, badge, onPress, testID }: LinkRowProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.primaryDark} />
      <View style={styles.text}>
        <Text variant="label">{title}</Text>
        {detail !== undefined && (
          <Text variant="small" muted>
            {detail}
          </Text>
        )}
        {badge !== undefined && <Badge label={badge.label} tone={badge.tone} />}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
});
