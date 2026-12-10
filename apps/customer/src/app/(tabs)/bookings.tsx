import { MyBookingsScope, unwrap, type BookingListItem, type HireRequestResponse } from '@payani/api';
import { Badge, Card, colors, LoadingView, MessageView, Segmented, spacing, Text } from '@payani/ui';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { SignInPrompt } from '@/components/SignInPrompt';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatMoney } from '@/lib/format';
import { hireStatusLabel, hireStatusTone, isRequestOpen, openQuotes } from '@/lib/hire';
import {
  bookingStatusLabel,
  bookingStatusTone,
  paymentStateLabel,
  paymentStateTone,
  tripTypeLabel,
} from '@/lib/labels';
import { queryKeys } from '@/lib/query';
import { useSession } from '@/stores/session';

const pageSize = 20;
type Scope = typeof MyBookingsScope.Upcoming | typeof MyBookingsScope.Past;

export default function BookingsScreen() {
  const { t } = useTranslation();
  const signedIn = useSession((state) => state.status === 'signedIn');
  const [scope, setScope] = useState<Scope>(MyBookingsScope.Upcoming);

  if (!signedIn) {
    return <SignInPrompt message={t('bookings.signInMessage')} />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.tabs}>
        <Segmented<Scope>
          value={scope}
          onChange={setScope}
          options={[
            { value: MyBookingsScope.Upcoming, label: t('bookings.upcoming') },
            { value: MyBookingsScope.Past, label: t('bookings.past') },
          ]}
        />
      </View>
      <BookingList scope={scope} />
    </View>
  );
}

function BookingList({ scope }: { scope: Scope }) {
  const { t } = useTranslation();
  const bookings = useInfiniteQuery({
    queryKey: queryKeys.bookings(scope),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.booking.GET('/api/booking/bookings', { params: { query: { scope, page: pageParam, pageSize } } }),
      ),
    getNextPageParam: (last) => (last.hasNextPage ? last.page + 1 : undefined),
  });

  if (bookings.isPending) return <LoadingView />;
  if (bookings.isError) {
    return (
      <MessageView
        tone="danger"
        title={errorMessage(bookings.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void bookings.refetch()}
      />
    );
  }

  const items = bookings.data.pages.flatMap((page) => page.items);
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={bookings.isRefetching}
          onRefresh={() => void bookings.refetch()}
          tintColor={colors.primary}
        />
      }
      onEndReached={() =>
        bookings.hasNextPage && !bookings.isFetchingNextPage && void bookings.fetchNextPage()
      }
      onEndReachedThreshold={0.4}
      ListEmptyComponent={
        <MessageView
          icon="ticket-outline"
          title={scope === MyBookingsScope.Upcoming ? t('bookings.noneUpcoming') : t('bookings.nonePast')}
          actionLabel={scope === MyBookingsScope.Upcoming ? t('bookings.findTrip') : undefined}
          onAction={scope === MyBookingsScope.Upcoming ? () => router.navigate('/') : undefined}
        />
      }
      ListHeaderComponent={scope === MyBookingsScope.Upcoming ? <OpenHireRequests /> : null}
      ListFooterComponent={bookings.isFetchingNextPage ? <LoadingView /> : null}
      renderItem={({ item }) => <BookingRow item={item} />}
    />
  );
}

/** Hire and airport transfer requests still waiting for quotes or a choice, above the bookings. */
function OpenHireRequests() {
  const { t } = useTranslation();
  const requests = useQuery({
    queryKey: queryKeys.hireRequests,
    queryFn: () =>
      unwrap(api.booking.GET('/api/booking/hire-requests', { params: { query: { page: 1, pageSize: 20 } } })),
    refetchInterval: 60_000,
  });
  const open = (requests.data?.items ?? []).filter((request) => isRequestOpen(request.status));
  if (open.length === 0) {
    return null;
  }
  return (
    <View style={styles.section}>
      <Text variant="label">{t('hire.openRequests')}</Text>
      {open.map((request) => (
        <HireRequestRow key={request.id} request={request} />
      ))}
    </View>
  );
}

function HireRequestRow({ request }: { request: HireRequestResponse }) {
  const { t, i18n } = useTranslation();
  const quotes = openQuotes(request.quotes);
  return (
    <Card
      onPress={() => router.push({ pathname: '/hire/[requestId]', params: { requestId: request.id } })}
      testID={`hire-${request.id}`}
    >
      <View style={styles.header}>
        <Text variant="label" style={styles.flex}>
          {tripTypeLabel(request.tripType, t)}
        </Text>
        <Badge label={hireStatusLabel(request.status, t)} tone={hireStatusTone(request.status)} />
      </View>
      <Text variant="small">{formatDateTime(request.pickupAtUtc, i18n.language)}</Text>
      <Text variant="caption" numberOfLines={1}>
        {request.pickupAddress} → {request.dropAddress}
      </Text>
      <Text variant="small" color={quotes.length > 0 ? colors.primaryDark : colors.textMuted}>
        {quotes.length > 0
          ? t('hire.quotesFrom', {
              count: quotes.length,
              price: formatMoney(quotes[0]!.price, i18n.language, quotes[0]!.currency),
            })
          : t('hire.waiting')}
      </Text>
    </Card>
  );
}

function BookingRow({ item }: { item: BookingListItem }) {
  const { t, i18n } = useTranslation();
  return (
    <Card
      onPress={() => router.push({ pathname: '/booking/[bookingId]', params: { bookingId: item.id } })}
      accessibilityLabel={`${item.reference}, ${item.fromStopName} → ${item.toStopName}`}
    >
      <View style={styles.header}>
        <Text variant="label" style={styles.flex}>
          {item.fromStopName} → {item.toStopName}
        </Text>
        <Badge label={bookingStatusLabel(item.status, t)} tone={bookingStatusTone(item.status)} />
      </View>
      <Text variant="small">{formatDateTime(item.departureUtc, i18n.language)}</Text>
      <View style={styles.header}>
        <Text variant="caption" style={styles.flex}>
          {item.reference} · {t('bookings.seats', { count: item.seats })} ·{' '}
          {formatMoney(item.totalAmount, i18n.language, item.currency)}
        </Text>
        <Badge label={paymentStateLabel(item.paymentState, t)} tone={paymentStateTone(item.paymentState)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  tabs: { padding: spacing.lg, paddingBottom: 0 },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  section: { gap: spacing.md, marginBottom: spacing.md },
});
