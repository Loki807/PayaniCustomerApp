import Ionicons from '@expo/vector-icons/Ionicons';
import { TripType } from '@payani/api';
import { Button, Card, colors, radius, Screen, Segmented, spacing, Text } from '@payani/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateStrip } from '@/components/DateStrip';
import { useSearch, type SearchTripType, type StopChoice } from '@/stores/search';

export default function SearchScreen() {
  const { t } = useTranslation();
  const { from, to, date, tripType, setDate, setTripType, swap, remember } = useSearch();
  const [error, setError] = useState<string | null>(null);

  function search() {
    if (!from || !to) {
      setError(t('search.pickBoth'));
      return;
    }
    if (from.id === to.id) {
      setError(t('search.sameStop'));
      return;
    }
    setError(null);
    remember();
    router.push('/results');
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Text variant="heading">{t('search.heading')}</Text>
        <Text muted>{t('search.subheading')}</Text>
      </View>

      <Card>
        <Segmented<SearchTripType>
          value={tripType}
          onChange={setTripType}
          options={[
            { value: TripType.Bus, label: t('tripType.bus') },
            { value: TripType.SharedVan, label: t('tripType.sharedVan') },
          ]}
        />
        <View style={styles.stops}>
          <View style={styles.stopFields}>
            <StopField
              label={t('search.from')}
              stop={from}
              onPress={() => router.push({ pathname: '/stops', params: { field: 'from' } })}
              testID="from"
            />
            <StopField
              label={t('search.to')}
              stop={to}
              onPress={() => router.push({ pathname: '/stops', params: { field: 'to' } })}
              testID="to"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.swap')}
            onPress={swap}
            style={styles.swap}
            hitSlop={8}
          >
            <Ionicons name="swap-vertical" size={22} color={colors.primaryDark} />
          </Pressable>
        </View>
        <Text variant="label">{t('search.date')}</Text>
        <DateStrip value={date} onChange={setDate} />
        {error !== null && (
          <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        <Button title={t('search.find')} icon="search" onPress={search} testID="search" />
      </Card>

      <Card
        onPress={() => router.push('/hire/new')}
        testID="hire-entry"
        accessibilityLabel={t('search.hireTitle')}
      >
        <View style={styles.note}>
          <Ionicons name="airplane-outline" size={26} color={colors.primaryDark} />
          <View style={styles.noteText}>
            <Text variant="label">{t('search.hireTitle')}</Text>
            <Text variant="small" muted>
              {t('search.hireText')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </View>
      </Card>
    </Screen>
  );
}

function StopField({
  label,
  stop,
  onPress,
  testID,
}: {
  label: string;
  stop: StopChoice | null;
  onPress: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${stop?.name ?? t('search.choose')}`}
      onPress={onPress}
      style={({ pressed }) => [styles.stopField, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
      <Text variant="caption">{label}</Text>
      <Text variant="body" muted={!stop} numberOfLines={1}>
        {stop?.name ?? t('search.choose')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.xs },
  stops: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stopFields: { flex: 1, gap: spacing.sm },
  stopField: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  swap: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  note: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  noteText: { flex: 1 },
});
