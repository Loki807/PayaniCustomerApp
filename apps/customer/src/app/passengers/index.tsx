import { Gender, unwrap, type SavedPassengerResponse } from '@payani/api';
import { Badge, Button, Card, colors, LoadingView, MessageView, spacing, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { displayPhone } from '@/lib/phone';
import { queryKeys } from '@/lib/query';

export default function PassengersScreen() {
  const { t } = useTranslation();
  const passengers = useQuery({
    queryKey: queryKeys.passengers,
    queryFn: () => unwrap(api.identity.GET('/api/identity/me/passengers')),
  });

  if (passengers.isPending) return <LoadingView />;
  if (passengers.isError) {
    return (
      <MessageView
        tone="danger"
        title={errorMessage(passengers.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void passengers.refetch()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={passengers.data}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <Text variant="small" muted>
            {t('passengers.intro')}
          </Text>
        }
        ListEmptyComponent={<MessageView icon="people-outline" title={t('passengers.none')} />}
        renderItem={({ item }) => <PassengerRow item={item} />}
      />
      <View style={styles.footer}>
        <Button
          title={t('passengers.add')}
          icon="person-add-outline"
          onPress={() => router.push('/passengers/edit')}
        />
      </View>
    </View>
  );
}

function PassengerRow({ item }: { item: SavedPassengerResponse }) {
  const { t } = useTranslation();
  const gender =
    item.gender === Gender.Female
      ? t('gender.female')
      : item.gender === Gender.Male
        ? t('gender.male')
        : null;
  return (
    <Card
      onPress={() => router.push({ pathname: '/passengers/edit', params: { id: item.id } })}
      accessibilityLabel={item.fullName}
    >
      <View style={styles.row}>
        <Text variant="label" style={styles.flex}>
          {item.fullName}
        </Text>
        {item.isDefault && <Badge label={t('passengers.default')} tone="success" />}
      </View>
      <Text variant="small" muted>
        {[displayPhone(item.phoneNumber), gender].filter(Boolean).join(' · ')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  footer: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
