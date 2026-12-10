import { languages, type LanguageCode } from '@payani/i18n';
import { displayPhone, errorMessage, unregisterPush } from '@payani/core';
import { Button, Card, colors, OptionList, Screen, Text } from '@payani/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { stopTripGps } from '@/lib/gps';
import { pushOptions } from '@/lib/push';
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
      <LanguageCard />
      <Card>
        <Text variant="label">{t('profile.help')}</Text>
        <Text variant="small" muted>
          {t('driver.account.help')}
        </Text>
      </Card>
      <SignOut />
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

function SignOut() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const signOut = useMutation({
    mutationFn: async () => {
      // Location sharing needs the session: stop it before the tokens go.
      await stopTripGps();
      const tokens = useSession.getState().tokens;
      if (tokens) {
        await unregisterPush(pushOptions).catch(() => undefined);
        await api.identity
          .POST('/api/identity/auth/logout', {
            body: { refreshToken: tokens.refreshToken, allDevices: false },
          })
          .catch(() => undefined);
      }
    },
    onSettled: () => {
      useSession.getState().signOut();
      queryClient.clear();
    },
  });
  return (
    <Button
      variant="danger"
      icon="log-out-outline"
      title={t('profile.signOut')}
      onPress={() => signOut.mutate()}
      loading={signOut.isPending}
      testID="sign-out"
    />
  );
}
