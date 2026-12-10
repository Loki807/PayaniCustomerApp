import { unwrap } from '@payani/api';
import { Button, colors, LoadingView, MessageView, spacing } from '@payani/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { api } from '@/lib/api';
import { apiUrl } from '@/lib/config';
import { errorMessage, isApiError } from '@/lib/errors';
import { checkoutHtml, outcomeFor, reachableActionUrl } from '@/lib/payhere';
import { queryKeys } from '@/lib/query';

/**
 * PayHere's hosted checkout inside the app. Payment Service signs the fields; PayHere then tells Payment Service the
 * result directly (notify URL), which confirms the booking. Coming back to return_url only means the customer is
 * done on PayHere's side, so the booking screen waits for the confirmation.
 */
export default function PayScreen() {
  const { t } = useTranslation();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const queryClient = useQueryClient();
  const [attempt, setAttempt] = useState(0);

  const checkout = useQuery({
    queryKey: ['checkout', bookingId, attempt],
    gcTime: 0,
    staleTime: Infinity,
    // Payment Service learns about a new booking from an event a moment after it is made: ask again shortly.
    retry: (count, error) => isApiError(error, 'payment.booking_not_found') && count < 10,
    retryDelay: 800,
    queryFn: () => unwrap(api.payment.POST('/api/payment/checkout', { body: { bookingId } })),
  });

  function finish(paid: boolean) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.booking(bookingId) });
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    router.replace({ pathname: '/booking/[bookingId]', params: { bookingId, fresh: paid ? '1' : '0' } });
  }

  if (checkout.isPending) {
    return <LoadingView label={t('pay.starting')} />;
  }
  if (checkout.isError) {
    return (
      <View style={styles.fill}>
        <MessageView
          tone="danger"
          icon="card-outline"
          title={t('pay.failedToStart')}
          message={errorMessage(checkout.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => setAttempt(attempt + 1)}
        />
        <View style={styles.footer}>
          <Button variant="secondary" title={t('pay.viewBooking')} onPress={() => finish(false)} />
        </View>
      </View>
    );
  }

  const { fields } = checkout.data;
  const html = checkoutHtml(reachableActionUrl(checkout.data, apiUrl), fields, t('pay.opening'));

  return (
    <View style={styles.fill}>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Button compact variant="ghost" title={t('common.cancel')} onPress={() => finish(false)} />
          ),
        }}
      />
      <WebView
        originWhitelist={['*']}
        source={{ html, baseUrl: apiUrl }}
        startInLoadingState
        renderLoading={() => <LoadingView label={t('pay.opening')} />}
        onShouldStartLoadWithRequest={(request) => {
          const outcome = outcomeFor(request.url, fields);
          if (outcome === null) return true;
          finish(outcome === 'returned');
          return false;
        }}
        style={styles.fill}
        testID="payhere"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  footer: { padding: spacing.lg },
});
