import Ionicons from '@expo/vector-icons/Ionicons';
import type { SeatLayoutResponse, SeatState } from '@payani/api';
import { colors, radius, spacing, Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { buildSeatGrid, type SeatView } from '@/lib/seat-map';

export interface SeatMapProps {
  layout: SeatLayoutResponse;
  states: readonly SeatState[];
  selected: readonly string[];
  onToggle: (seatNumber: string, view: SeatView) => void;
}

const seatSize = 44;

/** The vehicle drawn row by row: free seats can be tapped, held and booked seats are greyed out. */
export function SeatMap({ layout, states, selected, onToggle }: SeatMapProps) {
  const { t } = useTranslation();
  const decks = buildSeatGrid(layout, states, selected);

  return (
    <View style={styles.wrapper}>
      <Legend />
      {decks.map((deck) => (
        <View
          key={deck.deck}
          style={styles.deck}
          accessibilityLabel={decks.length > 1 ? t('seats.deck', { deck: deck.deck }) : undefined}
        >
          {decks.length > 1 && (
            <Text variant="label">{deck.deck === 1 ? t('seats.lowerDeck') : t('seats.upperDeck')}</Text>
          )}
          {deck.rows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.row}>
              {row.map((cell, columnIndex) => (
                <Cell key={columnIndex} cell={cell} onToggle={onToggle} />
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Cell({ cell, onToggle }: { cell: SeatView; onToggle: SeatMapProps['onToggle'] }) {
  const { t } = useTranslation();
  if (cell.kind === 'empty') {
    return <View style={styles.cell} />;
  }
  if (cell.kind === 'driver') {
    return (
      <View style={[styles.cell, styles.fixture]} accessibilityLabel={t('seats.driver')}>
        <Ionicons name="person-circle-outline" size={24} color={colors.textMuted} />
      </View>
    );
  }
  if (cell.kind === 'door') {
    return (
      <View style={[styles.cell, styles.fixture]} accessibilityLabel={t('seats.door')}>
        <Ionicons name="exit-outline" size={22} color={colors.textMuted} />
      </View>
    );
  }

  const stateLabel = {
    available: t('seats.available'),
    selected: t('seats.selected'),
    held: t('seats.held'),
    booked: t('seats.booked'),
    blocked: t('seats.unavailable'),
  }[cell.state];
  const label = `${t('seats.seat', { seat: cell.seatNumber })}, ${stateLabel}${cell.ladiesOnly ? `, ${t('seats.ladiesOnly')}` : ''}`;
  const tappable = cell.state === 'available' || cell.state === 'selected';

  return (
    <Pressable
      testID={`seat-${cell.seatNumber}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: cell.state === 'selected', disabled: !tappable }}
      disabled={!tappable}
      onPress={() => onToggle(cell.seatNumber, cell)}
      style={[
        styles.cell,
        styles.seat,
        cell.sleeper && styles.sleeper,
        cell.ladiesOnly && styles.ladies,
        cell.state === 'selected' && styles.selected,
        (cell.state === 'booked' || cell.state === 'held' || cell.state === 'blocked') && styles.taken,
      ]}
    >
      <Text
        variant="caption"
        color={cell.state === 'selected' ? colors.textOnPrimary : tappable ? colors.text : colors.disabled}
        style={styles.number}
      >
        {cell.seatNumber}
      </Text>
      {cell.state === 'held' && <Ionicons name="time-outline" size={10} color={colors.disabled} />}
    </Pressable>
  );
}

function Legend() {
  const { t } = useTranslation();
  const items = [
    { label: t('seats.available'), style: styles.seat },
    { label: t('seats.selected'), style: [styles.seat, styles.selected] },
    { label: t('seats.taken'), style: [styles.seat, styles.taken] },
    { label: t('seats.ladiesOnly'), style: [styles.seat, styles.ladies] },
  ];
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.swatch, item.style]} />
          <Text variant="caption">{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.md, alignItems: 'center' },
  deck: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  row: { flexDirection: 'row', gap: spacing.xs },
  cell: { width: seatSize, height: seatSize, alignItems: 'center', justifyContent: 'center' },
  fixture: { opacity: 0.8 },
  seat: {
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  sleeper: { height: seatSize * 1.4 },
  ladies: { borderColor: colors.ladies, backgroundColor: colors.ladiesSoft },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  taken: { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
  number: { fontWeight: '600' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  swatch: { width: 16, height: 16 },
});
