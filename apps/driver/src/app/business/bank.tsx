import { unwrap, type BankAccountRequest } from '@payani/api';
import { errorMessage } from '@payani/core';
import { Button, Card, colors, LoadingView, MessageView, Screen, Text, TextField } from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { fetchMyOwner } from '@/lib/my-owner';
import { bankErrors } from '@/lib/owner';
import { queryKeys } from '@/lib/query';

type Field = keyof BankAccountRequest;

/** Where Payani pays the weekly payouts. */
export default function BankScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const owner = useQuery({ queryKey: queryKeys.myOwner, queryFn: fetchMyOwner });

  if (owner.isPending) {
    return <LoadingView />;
  }
  if (owner.error || owner.data === null) {
    return (
      <MessageView
        icon="card-outline"
        tone="danger"
        title={owner.error ? errorMessage(owner.error, t) : t('driver.business.notApplied')}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }

  const current = owner.data.bankAccount;
  return (
    <BankForm
      initial={{
        bankName: current?.bankName ?? '',
        branchName: current?.branchName ?? '',
        accountName: current?.accountName ?? owner.data.businessName,
        accountNumber: current?.accountNumber ?? '',
      }}
      onSaved={(updated) => {
        queryClient.setQueryData(queryKeys.myOwner, updated);
        router.back();
      }}
    />
  );
}

function BankForm({
  initial,
  onSaved,
}: {
  initial: BankAccountRequest;
  onSaved: (owner: Awaited<ReturnType<typeof fetchMyOwner>>) => void;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState(initial);
  const [shown, setShown] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const set = (field: Field) => (text: string) => setValues((value) => ({ ...value, [field]: text }));
  const fieldError = (field: Field) => (shown[field] ? t(shown[field]) : undefined);

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.fleet.PUT('/api/fleet/owners/me/bank-account', {
          body: {
            bankName: values.bankName.trim(),
            branchName: values.branchName.trim(),
            accountName: values.accountName.trim(),
            accountNumber: values.accountNumber.replace(/[\s-]/g, ''),
          },
        }),
      ),
    onSuccess: onSaved,
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    const errors = bankErrors(values);
    setShown(errors);
    if (Object.keys(errors).length === 0) {
      save.mutate();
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
          <Button title={t('common.save')} onPress={submit} loading={save.isPending} testID="bank-save" />
        </>
      }
    >
      <Card>
        <Text variant="small" muted>
          {t('driver.bank.intro')}
        </Text>
      </Card>
      <TextField
        label={t('driver.bank.bankName')}
        value={values.bankName}
        onChangeText={set('bankName')}
        error={fieldError('bankName')}
        placeholder="Bank of Ceylon"
        maxLength={100}
        testID="bank-name"
      />
      <TextField
        label={t('driver.bank.branch')}
        value={values.branchName}
        onChangeText={set('branchName')}
        error={fieldError('branchName')}
        maxLength={100}
        testID="bank-branch"
      />
      <TextField
        label={t('driver.bank.accountName')}
        value={values.accountName}
        onChangeText={set('accountName')}
        error={fieldError('accountName')}
        maxLength={150}
        testID="bank-account-name"
      />
      <TextField
        label={t('driver.bank.accountNumber')}
        value={values.accountNumber}
        onChangeText={set('accountNumber')}
        error={fieldError('accountNumber')}
        keyboardType="number-pad"
        maxLength={24}
        testID="bank-account-number"
      />
    </Screen>
  );
}
