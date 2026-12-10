import { OwnerType, type OwnerResponse, type RegisterOwnerRequest } from '@payani/api';
import { normalizePhone } from '@payani/core';
import { Button, colors, Segmented, Text, TextField } from '@payani/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isNicNumber } from '@/lib/owner';

export interface OwnerFormValues {
  ownerType: OwnerType;
  businessName: string;
  contactName: string;
  phoneNumber: string;
  nicNumber: string;
  email: string;
  businessRegistrationNumber: string;
  address: string;
  city: string;
}

export function ownerFormValues(owner: OwnerResponse | null, phoneNumber = ''): OwnerFormValues {
  return {
    ownerType: owner?.ownerType ?? OwnerType.Individual,
    businessName: owner?.businessName ?? '',
    contactName: owner?.contactName ?? '',
    phoneNumber: owner?.phoneNumber ?? phoneNumber,
    nicNumber: owner?.nicNumber ?? '',
    email: owner?.email ?? '',
    businessRegistrationNumber: owner?.businessRegistrationNumber ?? '',
    address: owner?.address ?? '',
    city: owner?.city ?? '',
  };
}

type Field = keyof OwnerFormValues;

/** Field errors as translation keys; registering also checks the phone and NIC, which cannot change later. */
export function ownerFormErrors(
  values: OwnerFormValues,
  registering: boolean,
): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (values.businessName.trim().length < 2) {
    errors.businessName = 'driver.owner.required';
  }
  if (values.contactName.trim().length < 2) {
    errors.contactName = 'driver.owner.required';
  }
  if (values.address.trim().length < 5) {
    errors.address = 'driver.owner.required';
  }
  if (values.city.trim().length < 2) {
    errors.city = 'driver.owner.required';
  }
  if (values.email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'validation.email';
  }
  if (values.ownerType === OwnerType.Company && values.businessRegistrationNumber.trim() === '') {
    errors.businessRegistrationNumber = 'driver.owner.brnRequired';
  }
  if (registering) {
    if (normalizePhone(values.phoneNumber) === null) {
      errors.phoneNumber = 'validation.phone';
    }
    if (!isNicNumber(values.nicNumber)) {
      errors.nicNumber = 'driver.owner.nicInvalid';
    }
  }
  return errors;
}

export function toRegisterRequest(values: OwnerFormValues): RegisterOwnerRequest {
  return {
    ownerType: values.ownerType,
    businessName: values.businessName.trim(),
    contactName: values.contactName.trim(),
    phoneNumber: normalizePhone(values.phoneNumber) ?? values.phoneNumber.trim(),
    nicNumber: values.nicNumber.trim().toUpperCase(),
    email: values.email.trim() || null,
    businessRegistrationNumber: values.businessRegistrationNumber.trim() || null,
    address: values.address.trim(),
    city: values.city.trim(),
  };
}

export interface OwnerFormProps {
  initial: OwnerFormValues;
  /** True for a new application: owner type, phone and NIC can be entered; afterwards they are fixed. */
  registering: boolean;
  submitLabel: string;
  saving: boolean;
  error: string | null;
  onSubmit: (values: OwnerFormValues) => void;
}

/** The business details an owner applies with and can correct later. */
export function OwnerForm({ initial, registering, submitLabel, saving, error, onSubmit }: OwnerFormProps) {
  const { t } = useTranslation();
  const [values, setValues] = useState(initial);
  const [shown, setShown] = useState<Partial<Record<Field, string>>>({});
  const set = (field: Field) => (text: string) => setValues((current) => ({ ...current, [field]: text }));
  const fieldError = (field: Field) => (shown[field] ? t(shown[field]) : undefined);

  function submit() {
    const errors = ownerFormErrors(values, registering);
    setShown(errors);
    if (Object.keys(errors).length === 0) {
      onSubmit(values);
    }
  }

  return (
    <>
      {registering && (
        <Segmented<OwnerType>
          testID="owner-type"
          value={values.ownerType}
          onChange={(ownerType) => setValues((current) => ({ ...current, ownerType }))}
          options={[
            { value: OwnerType.Individual, label: t('driver.owner.individual') },
            { value: OwnerType.Company, label: t('driver.owner.company') },
          ]}
        />
      )}
      <TextField
        label={t('driver.owner.businessName')}
        hint={t('driver.owner.businessNameHint')}
        value={values.businessName}
        onChangeText={set('businessName')}
        error={fieldError('businessName')}
        maxLength={150}
        testID="business-name"
      />
      <TextField
        label={t('driver.owner.contactName')}
        value={values.contactName}
        onChangeText={set('contactName')}
        error={fieldError('contactName')}
        autoComplete="name"
        maxLength={150}
        testID="contact-name"
      />
      {registering && (
        <>
          <TextField
            label={t('auth.mobile')}
            value={values.phoneNumber}
            onChangeText={set('phoneNumber')}
            error={fieldError('phoneNumber')}
            keyboardType="phone-pad"
            testID="owner-phone"
          />
          <TextField
            label={t('driver.owner.nic')}
            hint={t('driver.owner.nicHint')}
            value={values.nicNumber}
            onChangeText={set('nicNumber')}
            error={fieldError('nicNumber')}
            autoCapitalize="characters"
            maxLength={12}
            testID="nic"
          />
        </>
      )}
      {values.ownerType === OwnerType.Company && (
        <TextField
          label={t('driver.owner.brn')}
          value={values.businessRegistrationNumber}
          onChangeText={set('businessRegistrationNumber')}
          error={fieldError('businessRegistrationNumber')}
          autoCapitalize="characters"
          maxLength={40}
          testID="brn"
        />
      )}
      <TextField
        label={t('driver.owner.email')}
        value={values.email}
        onChangeText={set('email')}
        error={fieldError('email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        maxLength={150}
        testID="owner-email"
      />
      <TextField
        label={t('driver.owner.address')}
        value={values.address}
        onChangeText={set('address')}
        error={fieldError('address')}
        multiline
        maxLength={300}
        testID="address"
      />
      <TextField
        label={t('driver.owner.city')}
        value={values.city}
        onChangeText={set('city')}
        error={fieldError('city')}
        maxLength={100}
        testID="city"
      />
      {error !== null && (
        <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" testID="owner-error">
          {error}
        </Text>
      )}
      <Button title={submitLabel} onPress={submit} loading={saving} testID="owner-submit" />
    </>
  );
}
