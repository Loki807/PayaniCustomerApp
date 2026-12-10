import { unwrap, type OpenHireRequest } from '@payani/api';
import { errorMessage, formatDateTime, formatMoney, vehicleTypeLabel } from '@payani/core';
import { Badge, Card, LoadingView, MessageView, Screen, spacing, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Meta } from '@/components/Meta';
import { api } from '@/lib/api';
import { requestTitle } from '@/lib/hire';
import { queryKeys } from '@/lib/query';

/** Open private hire and airport transfer requests the owner can quote for. */
export default function RequestsScreen() {
  const { t } = useTranslation();
  const requests = useQuery({
    queryKey: queryKeys.requests,
    queryFn: () => unwrap(api.booking.GET('/api/booking/fleet/hire-requests')),
    refetchInterval: 60_000,
  });

  return (
    <Screen refreshing={requests.isRefetching} onRefresh={() => void requests.refetch()}>
      <Text muted>{t('driver.requests.intro')}</Text>
      {requests.isPending && <LoadingView />}
      {requests.error && (
        <MessageView
          tone="danger"
          icon="cloud-offline-outline"
          title={errorMessage(requests.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => void requests.refetch()}
        />
      )}
      {requests.data?.length === 0 && (
        <MessageView
          icon="pricetags-outline"
          title={t('driver.requests.empty')}
          message={t('driver.requests.emptyHint')}
        />
      )}
      {requests.data?.map((request) => (
        <RequestCard key={request.id} request={request} />
      ))}
    </Screen>
  );
}

function RequestCard({ request }: { request: OpenHireRequest }) {
  const { t, i18n } = useTranslation();
  return (
    <Card
      onPress={() => router.push({ pathname: '/request/[requestId]', params: { requestId: request.id } })}
      testID={`request-${request.id}`}
    >
      <View style={styles.header}>
        <Text variant="label" style={styles.flex}>
          {requestTitle(request, t)}
        </Text>
        {request.myQuote ? (
          <Badge
            tone="success"
            label={t('driver.requests.quoted', {
              price: formatMoney(request.myQuote.price, i18n.language, request.myQuote.currency),
            })}
          />
        ) : (
          <Badge tone="info" label={t('driver.requests.new')} />
        )}
      </View>
      <Text variant="title">{formatDateTime(request.pickupAtUtc, i18n.language)}</Text>
      <Meta icon="location-outline" text={request.pickupAddress} />
      <Meta icon="flag-outline" text={request.dropAddress} />
      <View style={styles.meta}>
        <Meta icon="people-outline" text={t('driver.job.passengers', { count: request.passengerCount })} />
        <Meta
          icon="car-outline"
          text={`${vehicleTypeLabel(request.vehicleType, t)}${request.needsAirConditioning ? ' · A/C' : ''}`}
        />
        <Meta icon="chatbubbles-outline" text={t('driver.requests.offers', { count: request.quoteCount })} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
});
