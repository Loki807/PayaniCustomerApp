import { unregisterPush } from '@payani/core';
import { Button } from '@payani/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { stopTripGps } from '@/lib/gps';
import { pushOptions } from '@/lib/push';
import { useSession } from '@/stores/session';

/** Stops location sharing and push, ends the session on the server, then forgets it here. */
export function SignOutButton() {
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
