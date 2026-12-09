import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Chip, spacing } from '@payani/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet } from 'react-native';

import { addDays, colomboToday, formatIsoDate, toIsoDate } from '@/lib/format';

const quickDays = 14;
const maxDaysAhead = 90;

/** Today and the next two weeks as chips, plus a calendar for later dates (up to 90 days ahead). */
export function DateStrip({ value, onChange }: { value: string; onChange: (isoDate: string) => void }) {
  const { t, i18n } = useTranslation();
  const [picking, setPicking] = useState(false);
  const today = colomboToday();
  const days = Array.from({ length: quickDays }, (_, index) => addDays(today, index));
  const later = !days.includes(value);

  function label(day: string, index: number): string {
    if (index === 0) return t('search.today');
    if (index === 1) return t('search.tomorrow');
    return formatIsoDate(day, i18n.language);
  }

  function onPicked(event: DateTimePickerEvent, date?: Date) {
    setPicking(Platform.OS === 'ios' && event.type !== 'dismissed' && event.type !== 'set');
    if (event.type === 'set' && date) {
      onChange(toIsoDate(date));
      setPicking(false);
    }
  }

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {days.map((day, index) => (
          <Chip
            key={day}
            label={label(day, index)}
            selected={day === value}
            onPress={() => onChange(day)}
            testID={`date-${day}`}
          />
        ))}
        <Chip
          icon="calendar-outline"
          label={later ? formatIsoDate(value, i18n.language) : t('search.otherDate')}
          selected={later}
          onPress={() => setPicking(true)}
        />
      </ScrollView>
      {picking && (
        <DateTimePicker
          value={new Date(`${value}T12:00:00Z`)}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          minimumDate={new Date(`${today}T00:00:00Z`)}
          maximumDate={new Date(`${addDays(today, maxDaysAhead)}T12:00:00Z`)}
          onChange={onPicked}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingVertical: spacing.xs },
});
