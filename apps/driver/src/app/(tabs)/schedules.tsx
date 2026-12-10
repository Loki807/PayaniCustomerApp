import { unwrap } from '@payani/api';
import { errorMessage, formatMoney, tripTypeLabel } from '@payani/core';
import { Button, Card, LoadingView, MessageView, Screen, Segmented, Text } from '@payani/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LinkRow } from '@/components/LinkRow';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query';
import { daysLabel, shortTime } from '@/lib/schedules';

type Filter = 'active' | 'inactive';

/** The owner's regular departures; trips are generated from them every night for the next 30 days. */
export default function SchedulesScreen() {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState<Filter>('active');
  const schedules = useQuery({
    queryKey: [...queryKeys.schedules, filter],
    queryFn: () =>
      unwrap(
        api.trip.GET('/api/trip/owner/schedules', {
          params: { query: { isActive: filter === 'active', pageSize: 100 } },
        }),
      ),
  });

  return (
    <Screen
      refreshing={schedules.isRefetching}
      onRefresh={() => void schedules.refetch()}
      footer={
        <Button
          icon="add"
          title={t('driver.schedules.add')}
          onPress={() => router.push({ pathname: '/schedule/[scheduleId]', params: { scheduleId: 'new' } })}
          testID="add-schedule"
        />
      }
    >
      <Segmented<Filter>
        testID="schedule-filter"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'active', label: t('driver.schedules.active') },
          { value: 'inactive', label: t('driver.schedules.inactive') },
        ]}
      />
      {schedules.isPending && <LoadingView />}
      {schedules.error && (
        <MessageView
          icon="calendar-outline"
          tone="danger"
          title={errorMessage(schedules.error, t)}
          actionLabel={t('common.retry')}
          onAction={() => void schedules.refetch()}
        />
      )}
      {schedules.data &&
        (schedules.data.items.length === 0 ? (
          <Card>
            <Text muted>{t('driver.schedules.none')}</Text>
          </Card>
        ) : (
          <Card>
            {schedules.data.items.map((schedule) => (
              <LinkRow
                key={schedule.id}
                icon="time-outline"
                title={`${shortTime(schedule.departureTimeLocal)} · ${schedule.routeName}`}
                detail={[
                  daysLabel(schedule.days, t),
                  tripTypeLabel(schedule.tripType, t),
                  schedule.vehicleRegistration,
                  formatMoney(schedule.seatPrice, i18n.language),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() =>
                  router.push({ pathname: '/schedule/[scheduleId]', params: { scheduleId: schedule.id } })
                }
                testID={`schedule-${schedule.id}`}
              />
            ))}
          </Card>
        ))}
    </Screen>
  );
}
