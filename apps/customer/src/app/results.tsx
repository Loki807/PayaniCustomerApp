import { unwrap, VehicleType } from '@payani/api';
import { Button, Chip, colors, LoadingView, MessageView, Segmented, spacing, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { TripCard } from '@/components/TripCard';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { addDays, colomboToday, formatIsoDate } from '@/lib/format';
import { vehicleTypeLabel } from '@/lib/labels';
import { queryKeys } from '@/lib/query';
import {
  activeFilterCount,
  applyFilters,
  defaultFilters,
  toggle,
  type SortOrder,
  type TimeOfDay,
  type TripFilters,
} from '@/lib/trip-filters';
import { useSearch } from '@/stores/search';

const times: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night'];

export default function ResultsScreen() {
  const { t, i18n } = useTranslation();
  const { from, to, date, tripType, setDate } = useSearch();
  const [filters, setFilters] = useState<TripFilters>(defaultFilters);
  const [showFilters, setShowFilters] = useState(false);

  const trips = useQuery({
    queryKey: queryKeys.search(from?.id ?? '', to?.id ?? '', date, tripType, i18n.language),
    enabled: from !== null && to !== null,
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/search', {
          params: { query: { fromStopId: from!.id, toStopId: to!.id, date, tripType, lang: i18n.language } },
        }),
      ),
  });

  const visible = useMemo(() => applyFilters(trips.data ?? [], filters), [trips.data, filters]);
  const filterCount = activeFilterCount(filters);
  const timeLabels: Record<TimeOfDay, string> = {
    morning: t('results.morning'),
    afternoon: t('results.afternoon'),
    evening: t('results.evening'),
    night: t('results.night'),
  };

  if (!from || !to) {
    return (
      <MessageView
        title={t('search.pickBoth')}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: `${from.name} → ${to.name}` }} />
      <View style={styles.bar}>
        <View style={styles.dayRow}>
          <Button
            compact
            variant="ghost"
            icon="chevron-back"
            title={t('results.prevDay')}
            disabled={date <= colomboToday()}
            onPress={() => setDate(addDays(date, -1))}
          />
          <Text variant="label">{formatIsoDate(date, i18n.language)}</Text>
          <Button
            compact
            variant="ghost"
            icon="chevron-forward"
            title={t('results.nextDay')}
            onPress={() => setDate(addDays(date, 1))}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip
            icon="options-outline"
            label={filterCount > 0 ? t('results.filtersCount', { count: filterCount }) : t('results.filters')}
            selected={showFilters}
            onPress={() => setShowFilters((value) => !value)}
          />
          <Chip
            label={t('results.acOnly')}
            selected={filters.acOnly}
            onPress={() => setFilters({ ...filters, acOnly: !filters.acOnly })}
          />
          {times.map((time) => (
            <Chip
              key={time}
              label={timeLabels[time]}
              selected={filters.times.includes(time)}
              onPress={() => setFilters({ ...filters, times: toggle(filters.times, time) })}
            />
          ))}
        </ScrollView>
        {showFilters && (
          <View style={styles.panel}>
            <Text variant="label">{t('results.sortBy')}</Text>
            <Segmented<SortOrder>
              value={filters.sort}
              onChange={(sort) => setFilters({ ...filters, sort })}
              options={[
                { value: 'departure', label: t('results.sortDeparture') },
                { value: 'price', label: t('results.sortPrice') },
                { value: 'duration', label: t('results.sortDuration') },
              ]}
            />
            <Text variant="label">{t('results.vehicle')}</Text>
            <View style={styles.wrap}>
              {[VehicleType.Bus, VehicleType.Van, VehicleType.Car].map((type) => (
                <Chip
                  key={type}
                  label={vehicleTypeLabel(type, t)}
                  selected={filters.vehicleTypes.includes(type)}
                  onPress={() => setFilters({ ...filters, vehicleTypes: toggle(filters.vehicleTypes, type) })}
                />
              ))}
            </View>
            {filterCount > 0 && (
              <Button
                variant="ghost"
                compact
                title={t('results.clearFilters')}
                onPress={() => setFilters({ ...defaultFilters, sort: filters.sort })}
              />
            )}
          </View>
        )}
      </View>

      {trips.isPending ? (
        <LoadingView label={t('results.searching')} />
      ) : trips.isError ? (
        <MessageView
          tone="danger"
          icon="cloud-offline-outline"
          title={errorMessage(trips.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => void trips.refetch()}
        />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(trip) => trip.tripId}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={trips.isRefetching}
              onRefresh={() => void trips.refetch()}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            trips.data.length > 0 ? (
              <Text variant="caption">{t('results.count', { count: visible.length })}</Text>
            ) : null
          }
          ListEmptyComponent={
            <MessageView
              icon="bus-outline"
              title={trips.data.length === 0 ? t('results.none') : t('results.noneFiltered')}
              message={trips.data.length === 0 ? t('results.noneHint') : undefined}
              actionLabel={trips.data.length === 0 ? t('results.nextDay') : t('results.clearFilters')}
              onAction={() =>
                trips.data.length === 0 ? setDate(addDays(date, 1)) : setFilters(defaultFilters)
              }
            />
          }
          renderItem={({ item }) => (
            <TripCard
              trip={item}
              onPress={() =>
                router.push({
                  pathname: '/trip/[tripId]',
                  params: { tripId: item.tripId, fromStopId: item.from.id, toStopId: item.to.id },
                })
              }
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
  },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  panel: { gap: spacing.sm, paddingVertical: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
});
