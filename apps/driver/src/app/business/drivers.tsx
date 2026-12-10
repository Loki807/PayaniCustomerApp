import { DocumentSubject, unwrap } from '@payani/api';
import { displayPhone, errorMessage, formatIsoDate } from '@payani/core';
import { Button, Card, LoadingView, MessageView, Screen, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { LinkRow } from '@/components/LinkRow';
import { api } from '@/lib/api';
import { reviewStatusLabel, reviewStatusTone } from '@/lib/owner';
import { queryKeys } from '@/lib/query';

/** The owner's drivers with their review status; tap one for the licence and NIC. */
export default function DriversScreen() {
  const { t, i18n } = useTranslation();
  const drivers = useQuery({
    queryKey: queryKeys.drivers,
    queryFn: () => unwrap(api.fleet.GET('/api/fleet/drivers')),
  });

  if (drivers.isPending) {
    return <LoadingView />;
  }
  if (drivers.error) {
    return (
      <MessageView
        icon="people-outline"
        tone="danger"
        title={errorMessage(drivers.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void drivers.refetch()}
      />
    );
  }

  return (
    <Screen
      refreshing={drivers.isRefetching}
      onRefresh={() => void drivers.refetch()}
      footer={
        <Button
          icon="person-add-outline"
          title={t('driver.drivers.add')}
          onPress={() => router.push('/business/driver-new')}
          testID="add-driver"
        />
      }
    >
      {drivers.data.length === 0 ? (
        <Card>
          <Text muted>{t('driver.drivers.none')}</Text>
        </Card>
      ) : (
        <Card>
          {drivers.data.map((driver) => (
            <LinkRow
              key={driver.id}
              icon="person-outline"
              title={driver.fullName}
              detail={[
                displayPhone(driver.phoneNumber),
                t('driver.drivers.licenceUntil', {
                  date: formatIsoDate(driver.licenceExpiresOn, i18n.language),
                }),
                driver.isActive ? null : t('driver.drivers.inactive'),
              ]
                .filter(Boolean)
                .join(' · ')}
              badge={{ label: reviewStatusLabel(driver.status, t), tone: reviewStatusTone(driver.status) }}
              onPress={() =>
                router.push({
                  pathname: '/business/documents',
                  params: { subject: String(DocumentSubject.Driver), subjectId: driver.id },
                })
              }
              testID={`driver-${driver.id}`}
            />
          ))}
        </Card>
      )}
      <Text variant="small" muted>
        {t('driver.drivers.hint')}
      </Text>
    </Screen>
  );
}
