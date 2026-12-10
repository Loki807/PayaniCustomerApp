import { DocumentSubject, unwrap } from '@payani/api';
import { errorMessage, normalizePhone } from '@payani/core';
import { Button, colors, Screen, Text, TextField } from '@payani/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { driverErrors, type DriverFormValues } from '@/lib/owner';
import { queryKeys } from '@/lib/query';

/** Adds a driver for review; once approved, the driver signs in to this app with that mobile number. */
export default function NewDriverScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<DriverFormValues>({
    fullName: '',
    phoneNumber: '',
    nicNumber: '',
    licenceNumber: '',
    licenceExpiresOn: '',
  });
  const [shown, setShown] = useState<Partial<Record<keyof DriverFormValues, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const set = (field: keyof DriverFormValues) => (text: string) =>
    setValues((current) => ({ ...current, [field]: text }));
  const fieldError = (field: keyof DriverFormValues) => (shown[field] ? t(shown[field]) : undefined);

  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.fleet.POST('/api/fleet/drivers', {
          body: {
            fullName: values.fullName.trim(),
            phoneNumber: normalizePhone(values.phoneNumber) ?? values.phoneNumber.trim(),
            nicNumber: values.nicNumber.trim().toUpperCase(),
            licenceNumber: values.licenceNumber.trim().toUpperCase(),
            licenceExpiresOn: values.licenceExpiresOn.trim(),
          },
        }),
      ),
    onSuccess: async (driver) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.drivers });
      router.replace({
        pathname: '/business/documents',
        params: { subject: String(DocumentSubject.Driver), subjectId: driver.id },
      });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    const errors = driverErrors(values);
    setShown(errors);
    if (Object.keys(errors).length === 0) {
      create.mutate();
    }
  }

  return (
    <Screen
      footer={
        <>
          {error !== null && (
            <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <Button
            title={t('driver.drivers.save')}
            onPress={submit}
            loading={create.isPending}
            testID="driver-save"
          />
        </>
      }
    >
      <TextField
        label={t('driver.drivers.fullName')}
        value={values.fullName}
        onChangeText={set('fullName')}
        error={fieldError('fullName')}
        maxLength={150}
        testID="driver-name"
      />
      <TextField
        label={t('auth.mobile')}
        hint={t('driver.drivers.phoneHint')}
        value={values.phoneNumber}
        onChangeText={set('phoneNumber')}
        error={fieldError('phoneNumber')}
        keyboardType="phone-pad"
        testID="driver-phone"
      />
      <TextField
        label={t('driver.owner.nic')}
        value={values.nicNumber}
        onChangeText={set('nicNumber')}
        error={fieldError('nicNumber')}
        autoCapitalize="characters"
        maxLength={12}
        testID="driver-nic"
      />
      <TextField
        label={t('driver.drivers.licence')}
        value={values.licenceNumber}
        onChangeText={set('licenceNumber')}
        error={fieldError('licenceNumber')}
        autoCapitalize="characters"
        maxLength={20}
        testID="driver-licence"
      />
      <TextField
        label={t('driver.drivers.licenceExpires')}
        value={values.licenceExpiresOn}
        onChangeText={set('licenceExpiresOn')}
        error={fieldError('licenceExpiresOn')}
        placeholder="2028-04-30"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        testID="driver-licence-expiry"
      />
    </Screen>
  );
}
