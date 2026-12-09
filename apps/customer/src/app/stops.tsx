import Ionicons from '@expo/vector-icons/Ionicons';
import { StopType, unwrap, type StopResponse } from '@payani/api';
import { colors, LoadingView, MessageView, spacing, Text, TextField } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query';
import { useSearch } from '@/stores/search';

export default function StopsScreen() {
  const { t, i18n } = useTranslation();
  const { field } = useLocalSearchParams<{ field: 'from' | 'to' }>();
  const [text, setText] = useState('');
  const search = useDeferredValue(text.trim());
  const { setFrom, setTo } = useSearch();

  const stops = useQuery({
    queryKey: queryKeys.stops(search, i18n.language),
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/stops', {
          params: { query: { search: search || undefined, lang: i18n.language } },
        }),
      ),
  });

  function choose(stop: StopResponse) {
    const choice = { id: stop.id, name: stop.name, code: stop.code };
    if (field === 'to') setTo(choice);
    else setFrom(choice);
    router.back();
  }

  return (
    <View style={styles.screen}>
      <View style={styles.searchBox}>
        <TextField
          label={field === 'to' ? t('stops.whereTo') : t('stops.whereFrom')}
          placeholder={t('stops.placeholder')}
          value={text}
          onChangeText={setText}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          testID="stop-search"
        />
      </View>
      {stops.isPending ? (
        <LoadingView />
      ) : stops.isError ? (
        <MessageView
          tone="danger"
          icon="cloud-offline-outline"
          title={errorMessage(stops.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => void stops.refetch()}
        />
      ) : (
        <FlatList
          data={stops.data.filter((stop) => stop.stopType !== StopType.Airport)}
          keyExtractor={(stop) => stop.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<MessageView icon="location-outline" title={t('stops.none')} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.name}
              onPress={() => choose(item)}
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <Ionicons
                name={item.stopType === StopType.BusStand ? 'bus-outline' : 'location-outline'}
                size={22}
                color={colors.primaryDark}
              />
              <View style={styles.itemText}>
                <Text>{item.name}</Text>
                <Text variant="caption">{item.district}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  searchBox: { padding: spacing.lg, backgroundColor: colors.surface },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  itemText: { flex: 1 },
});
