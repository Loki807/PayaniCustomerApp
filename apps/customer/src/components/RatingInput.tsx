import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, spacing } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

export function RatingInput({
  value,
  onChange,
  readOnly = false,
}: {
  value: number;
  onChange?: (value: number) => void;
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View
      style={styles.row}
      accessibilityRole={readOnly ? 'text' : 'adjustable'}
      accessibilityLabel={t('review.stars', { count: value })}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          disabled={readOnly}
          accessibilityRole="button"
          accessibilityLabel={t('review.stars', { count: star })}
          onPress={() => onChange?.(star)}
          hitSlop={6}
          testID={`star-${star}`}
        >
          <Ionicons
            name={star <= value ? 'star' : 'star-outline'}
            size={readOnly ? 20 : 34}
            color={star <= value ? '#F59E0B' : colors.borderStrong}
          />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
});
