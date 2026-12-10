import { PassengerStatus, type PassengerResponse } from '@payani/api';
import { Badge, Card, colors, spacing, Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { displayPhone } from '@/lib/phone';

/** One passenger's e-ticket: the QR code the conductor scans at boarding, and the ticket code to read out. */
export function TicketCard({ passenger, showQr }: { passenger: PassengerResponse; showQr: boolean }) {
  const { t } = useTranslation();
  const ticket = passenger.ticket;
  const boarded = passenger.status === PassengerStatus.Boarded;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="label">{passenger.fullName}</Text>
          <Text variant="caption">{displayPhone(passenger.phoneNumber)}</Text>
        </View>
        {passenger.seatNumber ? (
          <Badge label={t('seats.seat', { seat: passenger.seatNumber })} tone="info" />
        ) : null}
      </View>
      {ticket && showQr && !ticket.isVoid ? (
        <View style={styles.qr} accessible accessibilityLabel={t('ticket.qrA11y', { code: ticket.code })}>
          <QRCode value={ticket.qrPayload} size={180} backgroundColor={colors.surface} color={colors.text} />
          <Text variant="label" selectable>
            {ticket.code}
          </Text>
          {boarded && <Badge label={t('ticket.boarded')} tone="success" />}
        </View>
      ) : ticket?.isVoid ? (
        <Badge label={t('ticket.void')} tone="danger" />
      ) : (
        <Text variant="caption">{t('ticket.afterPayment')}</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  qr: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
});
