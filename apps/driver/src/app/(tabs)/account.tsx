import { DocumentSubject } from '@payani/api';
import { languages, type LanguageCode } from '@payani/i18n';
import { displayPhone, errorMessage } from '@payani/core';
import { Card, colors, OptionList, Screen, Text } from '@payani/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LinkRow } from '@/components/LinkRow';
import { SignOutButton } from '@/components/SignOutButton';
import { fetchMyOwner } from '@/lib/my-owner';
import { queryKeys } from '@/lib/query';
import { isOwner } from '@/lib/roles';
import { useLanguage } from '@/lib/use-language';
import { useSession } from '@/stores/session';

export default function AccountScreen() {
  const { t } = useTranslation();
  const user = useSession((state) => state.user);
  return (
    <Screen>
      <Card>
        <Text variant="title">{user?.fullName ?? t('driver.account.noName')}</Text>
        {user && <Text muted>{displayPhone(user.phoneNumber)}</Text>}
        <Text variant="small">{isOwner(user) ? t('driver.account.owner') : t('driver.account.driver')}</Text>
      </Card>
      {isOwner(user) && <BusinessCard />}
      <LanguageCard />
      <Card>
        <Text variant="label">{t('profile.help')}</Text>
        <Text variant="small" muted>
          {t('driver.account.help')}
        </Text>
      </Card>
      <SignOutButton />
    </Screen>
  );
}

function LanguageCard() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { language, change, saving } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  return (
    <Card>
      <Text variant="label">{t('profile.language')}</Text>
      <OptionList<LanguageCode>
        testID="language"
        value={language}
        onChange={(code) => {
          setError(null);
          change(code)
            .then(() => queryClient.invalidateQueries())
            .catch((failure: unknown) => setError(errorMessage(failure, t)));
        }}
        options={languages.map((item) => ({ value: item.code, label: item.name }))}
      />
      {saving && <Text variant="caption">{t('common.saving')}</Text>}
      {error !== null && <Text color={colors.danger}>{error}</Text>}
    </Card>
  );
}

/** The owner's business: details, papers, vehicles, drivers and the payout bank account. */
function BusinessCard() {
  const { t } = useTranslation();
  const owner = useQuery({ queryKey: queryKeys.myOwner, queryFn: fetchMyOwner });
  const data = owner.data;
  return (
    <Card>
      <Text variant="label">{t('driver.business.title')}</Text>
      {owner.error && <Text color={colors.danger}>{errorMessage(owner.error, t)}</Text>}
      <LinkRow
        icon="briefcase-outline"
        title={t('driver.business.profile')}
        detail={data?.businessName}
        onPress={() => router.push('/business/profile')}
        testID="business-profile"
      />
      {data && (
        <LinkRow
          icon="document-text-outline"
          title={t('driver.documents.title')}
          detail={
            data.missingDocuments.length > 0
              ? t('driver.vehicles.missing', { count: data.missingDocuments.length })
              : undefined
          }
          onPress={() =>
            router.push({
              pathname: '/business/documents',
              params: { subject: String(DocumentSubject.Owner), subjectId: data.id },
            })
          }
          testID="business-documents"
        />
      )}
      <LinkRow
        icon="bus-outline"
        title={t('driver.business.vehicles')}
        onPress={() => router.push('/business/vehicles')}
        testID="business-vehicles"
      />
      <LinkRow
        icon="people-outline"
        title={t('driver.business.drivers')}
        onPress={() => router.push('/business/drivers')}
        testID="business-drivers"
      />
      <LinkRow
        icon="card-outline"
        title={t('driver.business.bank')}
        detail={
          data?.bankAccount
            ? `${data.bankAccount.bankName} ···${data.bankAccount.accountNumber.slice(-4)}`
            : t('driver.onboarding.bankMissing')
        }
        onPress={() => router.push('/business/bank')}
        testID="business-bank"
      />
    </Card>
  );
}
