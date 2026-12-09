import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from './Button';
import { Text } from './Text';
import { colors, spacing } from './theme';

export function LoadingView({ label }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={colors.primary} />
      {label !== undefined && <Text muted>{label}</Text>}
    </View>
  );
}

export interface MessageViewProps {
  icon?: ComponentProps<typeof Ionicons>['name'];
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'danger';
}

/** Empty lists, errors and prompts: an icon, a line or two, and at most one action. */
export function MessageView({
  icon = 'information-circle-outline',
  title,
  message,
  actionLabel,
  onAction,
  tone = 'neutral',
}: MessageViewProps) {
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={40} color={tone === 'danger' ? colors.danger : colors.textMuted} />
      <Text variant="title" center>
        {title}
      </Text>
      {message !== undefined && (
        <Text muted center>
          {message}
        </Text>
      )}
      {actionLabel !== undefined && onAction !== undefined && (
        <Button title={actionLabel} onPress={onAction} variant="secondary" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
});
