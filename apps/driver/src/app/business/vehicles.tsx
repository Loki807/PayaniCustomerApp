import { DocumentSubject, unwrap, VehicleType } from '@payani/api';
import { errorMessage, vehicleTypeLabel } from '@payani/core';
import { Button, Card, LoadingView, MessageView, Screen, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { LinkRow } from '@/components/LinkRow';
import { api } from '@/lib/api';
import { reviewStatusLabel, reviewStatusTone } from '@/lib/owner';
import { queryKeys } from '@/lib/query';

/** The owner's vehicles with their review status; tap one for its documents. */
export default function VehiclesScreen() {
  const { t } = useTranslation();
  const vehicles = useQuery({
    queryKey: queryKeys.vehicles,
    queryFn: () => unwrap(api.fleet.GET('/api/fleet/vehicles')),
  });

  if (vehicles.isPending) {
    return <LoadingView />;
  }
  if (vehicles.error) {
    return (
      <MessageView
        icon="bus-outline"
        tone="danger"
        title={errorMessage(vehicles.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void vehicles.refetch()}
      />
    );
  }

  return (
    <Screen
      refreshing={vehicles.isRefetching}
      onRefresh={() => void vehicles.refetch()}
      footer={
        <Button
          icon="add"
          title={t('driver.vehicles.add')}
          onPress={() => router.push('/business/vehicle-new')}
          testID="add-vehicle"
        />
      }
    >
      {vehicles.data.length === 0 ? (
        <Card>
          <Text muted>{t('driver.vehicles.none')}</Text>
        </Card>
      ) : (
        <Card>
          {vehicles.data.map((vehicle) => (
            <LinkRow
              key={vehicle.id}
              icon={vehicle.vehicleType === VehicleType.Car ? 'car-outline' : 'bus-outline'}
              title={vehicle.registrationNumber}
              detail={[
                vehicleTypeLabel(vehicle.vehicleType, t),
                `${vehicle.make} ${vehicle.model}`,
                t('driver.vehicles.seats', { count: vehicle.seatCount }),
                vehicle.missingDocuments.length > 0
                  ? t('driver.vehicles.missing', { count: vehicle.missingDocuments.length })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              badge={{ label: reviewStatusLabel(vehicle.status, t), tone: reviewStatusTone(vehicle.status) }}
              onPress={() =>
                router.push({
                  pathname: '/business/documents',
                  params: { subject: String(DocumentSubject.Vehicle), subjectId: vehicle.id },
                })
              }
              testID={`vehicle-${vehicle.registrationNumber}`}
            />
          ))}
        </Card>
      )}
      <Text variant="small" muted>
        {t('driver.vehicles.hint')}
      </Text>
    </Screen>
  );
}
