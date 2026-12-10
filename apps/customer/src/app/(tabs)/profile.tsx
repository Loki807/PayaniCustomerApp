import Ionicons from '@expo/vector-icons/Ionicons';
import { unwrap } from '@payani/api';
import { unregisterPush } from '@payani/core';
import { languages, type LanguageCode } from '@payani/i18n';
import { Button, Card, colors, LoadingView, OptionList, Screen, spacing, Text, TextField } from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { displayPhone } from '@/lib/phone';
import { pushOptions } from '@/lib/push';
import { queryClient as sharedClient, queryKeys } from '@/lib/query';
import { useLanguage } from '@/lib/use-language';
import { useSession } from '@/stores/session';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const signedIn = useSession((state) => state.status === 'signedIn');

  return (
    <Screen>
      {signedIn ? <Account /> : <SignedOut />}
      <LanguageCard />
      <Card>
        <Text variant="label">{t('profile.help')}</Text>
        <Text variant="small" muted>
          {t('profile.helpText')}
        </Text>
      </Card>
      {signedIn && <SignOut />}
    </Screen>
  );
}

function SignedOut() {
  const { t } = useTranslation();
  return (
    <Card>
      <Text variant="title">{t('auth.signInTitle')}</Text>
      <Text variant="small" muted>
        {t('profile.signInMessage')}
      </Text>
      <Button title={t('auth.signIn')} icon="log-in-outline" onPress={() => router.push('/sign-in')} />
    </Card>
  );
}

function Account() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const setUser = useSession((state) => state.setUser);
  const profile = useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => unwrap(api.identity.GET('/api/identity/me')),
  });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fill the form whenever a fresh copy of the profile arrives.
  const [loadedProfile, setLoadedProfile] = useState(profile.data);
  if (profile.data && profile.data !== loadedProfile) {
    setLoadedProfile(profile.data);
    setFullName(profile.data.fullName ?? '');
    setEmail(profile.data.email ?? '');
  }

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.identity.PUT('/api/identity/me', {
          body: {
            fullName: fullName.trim() || null,
            email: email.trim() || null,
            languageCode: i18n.language,
          },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.profile, updated);
      const user = useSession.getState().user;
      if (user) setUser({ ...user, fullName: updated.fullName ?? null, email: updated.email ?? null });
      setEditing(false);
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function submit() {
    if (fullName.trim().length < 2) {
      setError(t('validation.name'));
      return;
    }
    if (email.trim() !== '' && !z.string().email().safeParse(email.trim()).success) {
      setError(t('validation.email'));
      return;
    }
    setError(null);
    save.mutate();
  }

  if (profile.isPending) return <LoadingView />;
  if (profile.isError) return <Text color={colors.danger}>{errorMessage(profile.error, t)}</Text>;

  return (
    <>
      <Card>
        <View style={styles.header}>
          <Ionicons name="person-circle" size={48} color={colors.primary} />
          <View style={styles.flex}>
            <Text variant="title">{profile.data.fullName ?? t('profile.noName')}</Text>
            <Text variant="small" muted>
              {displayPhone(profile.data.phoneNumber)}
            </Text>
            {profile.data.email ? <Text variant="caption">{profile.data.email}</Text> : null}
          </View>
          {!editing && (
            <Button
              compact
              variant="ghost"
              icon="create-outline"
              title={t('profile.edit')}
              onPress={() => setEditing(true)}
            />
          )}
        </View>
        {editing && (
          <>
            <TextField
              label={t('checkout.fullName')}
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />
            <TextField
              label={t('checkout.email')}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            {error !== null && <Text color={colors.danger}>{error}</Text>}
            <View style={styles.actions}>
              <Button variant="ghost" title={t('common.cancel')} onPress={() => setEditing(false)} />
              <Button title={t('common.save')} loading={save.isPending} onPress={submit} />
            </View>
          </>
        )}
      </Card>
      <Pressable accessibilityRole="button" onPress={() => router.push('/passengers')}>
        <Card>
          <View style={styles.header}>
            <Ionicons name="people-outline" size={24} color={colors.primaryDark} />
            <View style={styles.flex}>
              <Text variant="label">{t('passengers.title')}</Text>
              <Text variant="caption">{t('passengers.hint')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </View>
        </Card>
      </Pressable>
    </>
  );
}

function LanguageCard() {
  const { t } = useTranslation();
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
            .then(() => sharedClient.invalidateQueries())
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
      loading={signOut.isPending}
      onPress={() => signOut.mutate()}
    />
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
