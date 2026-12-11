import { DocumentSubject, unwrap, VehicleType } from '@payani/api';
import { errorMessage, vehicleTypeLabel } from '@payani/core';
import { Button, Chip, colors, Screen, Segmented, spacing, Text, TextField } from '@payani/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { vehicleErrors, type VehicleFormValues } from '@/lib/owner';
import { queryKeys } from '@/lib/query';

/** Registers a vehicle for review; its papers are uploaded next. */
export default function NewVehicleScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<VehicleFormValues>({
    registrationNumber: '',
    vehicleType: VehicleType.Van,
    make: '',
    model: '',
    year: '',
    seats: '',
    hasAirConditioning: true,
    routePermitNumber: '',
    features: '',
  });
  const [shown, setShown] = useState<Partial<Record<keyof VehicleFormValues, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const set = (field: keyof VehicleFormValues) => (text: string) =>
    setValues((current) => ({ ...current, [field]: text }));
  const fieldError = (field: keyof VehicleFormValues) => (shown[field] ? t(shown[field]) : undefined);

  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.fleet.POST('/api/fleet/vehicles', {
          body: {
            registrationNumber: values.registrationNumber.trim().toUpperCase(),
            vehicleType: values.vehicleType,
            make: values.make.trim(),
            model: values.model.trim(),
            yearOfManufacture: Number(values.year),
            seatCount: Number(values.seats),
            hasAirConditioning: values.hasAirConditioning,
            routePermitNumber: values.routePermitNumber.trim() || null,
            features: values.features.trim() || null,
          },
        }),
      ),
    onSuccess: async (vehicle) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
      router.replace({
        pathname: '/business/documents',
        params: { subject: String(DocumentSubject.Vehicle), subjectId: vehicle.id },
      });
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    const errors = vehicleErrors(values, new Date().getFullYear());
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
            title={t('driver.vehicles.save')}
            onPress={submit}
            loading={create.isPending}
            testID="vehicle-save"
          />
        </>
      }
    >
      <Segmented<VehicleType>
        testID="vehicle-type"
        value={values.vehicleType}
        onChange={(vehicleType) => setValues((current) => ({ ...current, vehicleType }))}
        options={[VehicleType.Bus, VehicleType.Van, VehicleType.Car].map((value) => ({
          value,
          label: vehicleTypeLabel(value, t),
        }))}
      />
      <TextField
        label={t('driver.vehicles.registration')}
        hint={t('driver.vehicles.registrationHint')}
        value={values.registrationNumber}
        onChangeText={set('registrationNumber')}
        error={fieldError('registrationNumber')}
        autoCapitalize="characters"
        maxLength={20}
        testID="registration"
      />
      <View style={styles.row}>
        <View style={styles.half}>
          <TextField
            label={t('driver.vehicles.make')}
            value={values.make}
            onChangeText={set('make')}
            error={fieldError('make')}
            placeholder="Toyota"
            maxLength={60}
            testID="make"
          />
        </View>
        <View style={styles.half}>
          <TextField
            label={t('driver.vehicles.model')}
            value={values.model}
            onChangeText={set('model')}
            error={fieldError('model')}
            placeholder="KDH 201"
            maxLength={60}
            testID="model"
          />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.half}>
          <TextField
            label={t('driver.vehicles.year')}
            value={values.year}
            onChangeText={set('year')}
            error={fieldError('year')}
            keyboardType="number-pad"
            maxLength={4}
            testID="year"
          />
        </View>
        <View style={styles.half}>
          <TextField
            label={t('driver.vehicles.seatCount')}
            value={values.seats}
            onChangeText={set('seats')}
            error={fieldError('seats')}
            keyboardType="number-pad"
            maxLength={2}
            testID="seats"
          />
        </View>
      </View>
      <Chip
        label={t('driver.vehicles.ac')}
        icon={values.hasAirConditioning ? 'snow' : 'snow-outline'}
        selected={values.hasAirConditioning}
        onPress={() =>
          setValues((current) => ({ ...current, hasAirConditioning: !current.hasAirConditioning }))
        }
        testID="ac"
      />
      {values.vehicleType === VehicleType.Bus && (
        <TextField
          label={t('driver.vehicles.permit')}
          value={values.routePermitNumber}
          onChangeText={set('routePermitNumber')}
          error={fieldError('routePermitNumber')}
          autoCapitalize="characters"
          maxLength={50}
          testID="permit"
        />
      )}
      <TextField
        label={t('driver.vehicles.features')}
        hint={t('driver.vehicles.featuresHint')}
        value={values.features}
        onChangeText={set('features')}
        maxLength={300}
        testID="features"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
});
