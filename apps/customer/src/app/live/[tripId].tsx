import Ionicons from '@expo/vector-icons/Ionicons';
import { TrackingStatus } from '@payani/api';
import { colors, MessageView, radius, spacing, Text } from '@payani/ui';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/lib/errors';
import { formatTime } from '@/lib/format';
import { useLiveTrip } from '@/lib/use-live-trip';

/** All of Sri Lanka, until the vehicle's first position arrives. */
const sriLanka: Region = { latitude: 7.87, longitude: 80.77, latitudeDelta: 3.6, longitudeDelta: 3.6 };
const closeUp = { latitudeDelta: 0.05, longitudeDelta: 0.05 };

/** Where the vehicle is now, on a map that follows it. */
export default function LiveTripScreen() {
  const { tripId, label } = useLocalSearchParams<{ tripId: string; label?: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const live = useLiveTrip(tripId);
  const [follow, setFollow] = useState(true);

  if (live.error?.code === 'tracking.forbidden') {
    return <MessageView icon="lock-closed-outline" tone="danger" title={errorMessage(live.error, t)} />;
  }

  const position = live.position;
  const region: Region | undefined =
    position && follow
      ? { latitude: position.latitude, longitude: position.longitude, ...closeUp }
      : undefined;

  return (
    <View style={styles.fill}>
      <MapView
        style={StyleSheet.absoluteFill}
        initialRegion={sriLanka}
        region={region}
        onPanDrag={() => setFollow(false)}
        showsCompass
        accessibilityLabel={t('live.mapLabel')}
      >
        {position && (
          <Marker
            coordinate={{ latitude: position.latitude, longitude: position.longitude }}
            title={label ?? t('live.vehicle')}
            description={t('live.updated', { time: formatTime(position.at, i18n.language) })}
            rotation={position.heading ?? 0}
            flat
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.marker}>
              <Ionicons name="bus" size={20} color={colors.textOnPrimary} />
            </View>
          </Marker>
        )}
      </MapView>

      <View
        style={[styles.panel, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
        testID="live-panel"
      >
        <Text variant="title">{statusText(live.status, position !== null, t)}</Text>
        {position && (
          <Text variant="small" muted>
            {t('live.updated', { time: formatTime(position.at, i18n.language) })}
            {position.speedKmh !== null
              ? ` · ${t('live.speed', { speed: Math.round(position.speedKmh) })}`
              : ''}
          </Text>
        )}
        {!live.connected && (
          <View style={styles.offline}>
            <Ionicons name="cloud-offline-outline" size={16} color={colors.warning} />
            <Text variant="small" color={colors.warning}>
              {live.error ? errorMessage(live.error, t) : t('live.connecting')}
            </Text>
          </View>
        )}
        {!follow && position && (
          <Text
            variant="small"
            color={colors.primaryDark}
            onPress={() => setFollow(true)}
            accessibilityRole="button"
          >
            {t('live.follow')}
          </Text>
        )}
      </View>
    </View>
  );
}

function statusText(status: TrackingStatus | null, hasPosition: boolean, t: (key: string) => string): string {
  switch (status) {
    case TrackingStatus.InProgress:
      return hasPosition ? t('live.onTheWay') : t('live.startedNoPosition');
    case TrackingStatus.Completed:
      return t('live.completed');
    case TrackingStatus.Cancelled:
      return t('live.cancelled');
    case TrackingStatus.NotStarted:
      return t('live.notStarted');
    case null:
      return t('live.connecting');
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  marker: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.textOnPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  offline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
