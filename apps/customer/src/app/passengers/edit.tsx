import { Gender, unwrap } from '@payani/api';
import { Button, colors, Segmented, spacing, Text, TextField } from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { displayPhone, normalizePhone } from '@/lib/phone';
import { queryKeys } from '@/lib/query';

export default function EditPassengerScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const queryClient = useQueryClient();
  const passengers = useQuery({
    queryKey: queryKeys.passengers,
    queryFn: () => unwrap(api.identity.GET('/api/identity/me/passengers')),
  });
  const existing = passengers.data?.find((item) => item.id === id);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender>(Gender.Unspecified);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fill the form once the saved passenger has loaded.
  const [loaded, setLoaded] = useState<typeof existing>(undefined);
  if (existing && existing !== loaded) {
    setLoaded(existing);
    setFullName(existing.fullName);
    setPhone(displayPhone(existing.phoneNumber));
    setGender(existing.gender);
    setIsDefault(existing.isDefault);
  }

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.passengers });
    router.back();
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        fullName: fullName.trim(),
        phoneNumber: normalizePhone(phone)!,
        gender,
        identityNumber: existing?.identityNumber ?? null,
        isDefault,
      };
      return id
        ? unwrap(
            api.identity.PUT('/api/identity/me/passengers/{passengerId}', {
              params: { path: { passengerId: id } },
              body,
            }),
          )
        : unwrap(api.identity.POST('/api/identity/me/passengers', { body }));
    },
    onSuccess: done,
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.identity.DELETE('/api/identity/me/passengers/{passengerId}', {
          params: { path: { passengerId: id! } },
        }),
      ),
    onSuccess: done,
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    if (fullName.trim().length < 2) return setError(t('validation.name'));
    if (!normalizePhone(phone)) return setError(t('validation.phone'));
    setError(null);
    save.mutate();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? t('passengers.editTitle') : t('passengers.add') }} />
      <TextField
        label={t('checkout.fullName')}
        value={fullName}
        onChangeText={setFullName}
        autoCapitalize="words"
      />
      <TextField
        label={t('checkout.mobile')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="077 123 4567"
      />
      <View style={styles.field}>
        <Text variant="label">{t('checkout.gender')}</Text>
        <Segmented<Gender>
          value={gender}
          onChange={setGender}
          options={[
            { value: Gender.Female, label: t('gender.female') },
            { value: Gender.Male, label: t('gender.male') },
            { value: Gender.Unspecified, label: t('gender.unspecified') },
          ]}
        />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.flex}>{t('passengers.makeDefault')}</Text>
        <Switch
          value={isDefault}
          onValueChange={setIsDefault}
          trackColor={{ true: colors.primary }}
          accessibilityLabel={t('passengers.makeDefault')}
        />
      </View>
      {error !== null && <Text color={colors.danger}>{error}</Text>}
      <Button title={t('common.save')} onPress={submit} loading={save.isPending} />
      {id !== undefined && (
        <Button
          variant="danger"
          title={t('passengers.remove')}
          onPress={() => remove.mutate()}
          loading={remove.isPending}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
