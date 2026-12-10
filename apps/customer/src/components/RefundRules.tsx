import { Text } from '@payani/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export interface RefundRule {
  minHoursBeforeDeparture: number;
  refundPercent: number;
}

/** "24 hours or more before: 90% back" lines, most generous first. */
export function RefundRules({ rules }: { rules: readonly RefundRule[] }) {
  const { t } = useTranslation();
  if (rules.length === 0) {
    return (
      <Text variant="small" muted>
        {t('refund.none')}
      </Text>
    );
  }

  const sorted = [...rules].sort((a, b) => b.minHoursBeforeDeparture - a.minHoursBeforeDeparture);
  return (
    <View>
      {sorted.map((rule) => (
        <Text key={rule.minHoursBeforeDeparture} variant="small">
          {rule.minHoursBeforeDeparture > 0
            ? t('refund.rule', { hours: rule.minHoursBeforeDeparture, percent: rule.refundPercent })
            : t('refund.ruleLast', { percent: rule.refundPercent })}
        </Text>
      ))}
      <Text variant="caption">{t('refund.feeNote')}</Text>
    </View>
  );
}
