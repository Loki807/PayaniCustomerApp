import { unwrap } from '@payani/api';
import { errorMessage } from '@payani/core';
import { Card, LoadingView, MessageView, Row, Screen, Text } from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { OwnerForm, ownerFormValues, type OwnerFormValues } from '@/components/OwnerForm';
import { api } from '@/lib/api';
import { fetchMyOwner } from '@/lib/my-owner';
import { queryKeys } from '@/lib/query';

/** The owner's business details; the phone and NIC are fixed once applied (Support changes them). */
export default function ProfileScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const owner = useQuery({ queryKey: queryKeys.myOwner, queryFn: fetchMyOwner });
  const save = useMutation({
    mutationFn: (values: OwnerFormValues) =>
      unwrap(
        api.fleet.PUT('/api/fleet/owners/me', {
          body: {
            businessName: values.businessName.trim(),
            contactName: values.contactName.trim(),
            email: values.email.trim() || null,
            businessRegistrationNumber: values.businessRegistrationNumber.trim() || null,
            address: values.address.trim(),
            city: values.city.trim(),
          },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.myOwner, updated);
      router.back();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  if (owner.isPending) {
    return <LoadingView />;
  }
  if (owner.error || owner.data === null) {
    return (
      <MessageView
        icon="briefcase-outline"
        tone="danger"
        title={owner.error ? errorMessage(owner.error, t) : t('driver.business.notApplied')}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }

  return (
    <Screen>
      <Card>
        <Text variant="label">{t('driver.business.fixed')}</Text>
        <Row label={t('auth.mobile')} value={owner.data.phoneNumber} />
        <Row label={t('driver.owner.nic')} value={owner.data.nicNumber} />
      </Card>
      <OwnerForm
        initial={ownerFormValues(owner.data)}
        registering={false}
        submitLabel={t('common.save')}
        saving={save.isPending}
        error={error}
        onSubmit={(values) => save.mutate(values)}
      />
    </Screen>
  );
}
