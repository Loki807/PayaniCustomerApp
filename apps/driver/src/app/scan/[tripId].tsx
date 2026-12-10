import Ionicons from '@expo/vector-icons/Ionicons';
import { unwrap, type ScanResult } from '@payani/api';
import { errorMessage, formatMoney } from '@payani/core';
import { Button, Card, colors, MessageView, radius, spacing, Text, TextField } from '@payani/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query';

type Outcome = { kind: 'boarded'; result: ScanResult } | { kind: 'failed'; message: string };

/** Scans a passenger's QR ticket: a valid ticket boards the passenger at once. */
export default function ScanScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [permission, requestPermission] = useCameraPermissions();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [manual, setManual] = useState('');

  const scan = useMutation({
    mutationFn: (code: string) =>
      unwrap(
        api.booking.POST('/api/booking/fleet/trips/{tripId}/scan', {
          params: { path: { tripId } },
          body: { code },
        }),
      ),
    onSuccess: (result) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setOutcome({ kind: 'boarded', result });
      void queryClient.invalidateQueries({ queryKey: queryKeys.manifest(tripId) });
    },
    onError: (failure) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setOutcome({ kind: 'failed', message: errorMessage(failure, t) });
    },
  });

  // One ticket at a time: the camera stops reading while a scan is sent or its result is on screen.
  const reading = outcome === null && !scan.isPending;

  function onScanned(event: BarcodeScanningResult) {
    if (reading && event.data.trim() !== '') {
      scan.mutate(event.data.trim());
    }
  }

  function next() {
    setOutcome(null);
    setManual('');
  }

  if (permission === null) {
    return <View style={styles.black} />;
  }

  if (!permission.granted) {
    return (
      <MessageView
        icon="camera-outline"
        title={t('driver.scan.permissionTitle')}
        message={t('driver.scan.permissionMessage')}
        actionLabel={permission.canAskAgain ? t('driver.scan.allow') : t('common.back')}
        onAction={() => (permission.canAskAgain ? void requestPermission() : router.back())}
      />
    );
  }

  return (
    <View style={styles.black}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={reading ? onScanned : undefined}
      />
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg },
        ]}
      >
        <View style={styles.topRow}>
          <Text variant="label" color={colors.textOnPrimary}>
            {t('driver.scan.hint')}
          </Text>
          <Button compact variant="secondary" title={t('driver.scan.done')} onPress={() => router.back()} />
        </View>

        <View style={styles.frame} accessibilityElementsHidden />

        {outcome === null ? (
          <Card>
            <TextField
              label={t('driver.scan.manual')}
              value={manual}
              onChangeText={setManual}
              autoCapitalize="none"
              autoCorrect={false}
              testID="manual-code"
            />
            <Button
              variant="secondary"
              title={t('driver.scan.check')}
              onPress={() => scan.mutate(manual.trim())}
              disabled={manual.trim().length < 6}
              loading={scan.isPending}
            />
          </Card>
        ) : outcome.kind === 'boarded' ? (
          <Card testID="scan-ok">
            <View style={styles.resultTitle}>
              <Ionicons name="checkmark-circle" size={28} color={colors.primary} />
              <Text variant="title" color={colors.primaryDark}>
                {t('driver.scan.boarded')}
              </Text>
            </View>
            <Text variant="label">{outcome.result.passenger.fullName}</Text>
            {outcome.result.passenger.seatNumber ? (
              <Text>{t('driver.passengers.seat', { seat: outcome.result.passenger.seatNumber })}</Text>
            ) : null}
            {outcome.result.otherPassengersOnBooking > 0 && (
              <Text variant="small" muted>
                {t('driver.scan.others', { count: outcome.result.otherPassengersOnBooking })}
              </Text>
            )}
            {outcome.result.cashDue > 0 && (
              <Text variant="label" color={colors.warning}>
                {t('driver.passengers.cashDue', {
                  amount: formatMoney(outcome.result.cashDue, i18n.language, 'LKR'),
                })}
              </Text>
            )}
            <Button title={t('driver.scan.next')} icon="qr-code-outline" onPress={next} testID="scan-next" />
          </Card>
        ) : (
          <Card testID="scan-failed">
            <View style={styles.resultTitle}>
              <Ionicons name="close-circle" size={28} color={colors.danger} />
              <Text variant="title" color={colors.danger}>
                {t('driver.scan.failed')}
              </Text>
            </View>
            <Text>{outcome.message}</Text>
            <Button title={t('driver.scan.next')} icon="qr-code-outline" onPress={next} testID="scan-next" />
          </Card>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: spacing.lg, gap: spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  frame: {
    alignSelf: 'center',
    width: 240,
    height: 240,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.textOnPrimary,
  },
  resultTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
