import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { colors, radius, spacing } from './theme';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  testID?: string;
}

/** A whole number with minus and plus buttons, such as the number of passengers. */
export function Stepper({ label, value, min, max, onChange, testID }: StepperProps) {
  return (
    <View style={styles.row} testID={testID}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={styles.controls}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value }}
      >
        <Step
          icon="remove"
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
          label={`${label} −`}
        />
        <Text variant="title" style={styles.value} testID={testID ? `${testID}-value` : undefined}>
          {value}
        </Text>
        <Step icon="add" disabled={value >= max} onPress={() => onChange(value + 1)} label={`${label} +`} />
      </View>
    </View>
  );
}

function Step({
  icon,
  disabled,
  onPress,
  label,
}: {
  icon: 'add' | 'remove';
  disabled: boolean;
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[styles.step, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={20} color={disabled ? colors.disabled : colors.primaryDark} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  label: { flex: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  value: { minWidth: 28, textAlign: 'center' },
  step: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  disabled: { backgroundColor: colors.surfaceMuted },
});
