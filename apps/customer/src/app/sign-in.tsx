import { unwrap, type RequestOtpResponse } from '@payani/api';
import { Button, colors, spacing, Text, TextField } from '@payani/ui';
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatCountdown } from '@/lib/format';
import { displayPhone, normalizePhone } from '@/lib/phone';
import { useCountdown } from '@/lib/use-countdown';
import { useSession } from '@/stores/session';

type Step = 'phone' | 'code' | 'name';

export default function SignInScreen() {
  const { t, i18n } = useTranslation();
  const signIn = useSession((state) => state.signIn);
  const setUser = useSession((state) => state.setUser);
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<RequestOtpResponse | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const resendIn = useCountdown(resendAt);

  const request = useMutation({
    mutationFn: (phoneNumber: string) =>
      unwrap(
        api.identity.POST('/api/identity/auth/otp/request', {
          body: { phoneNumber, languageCode: i18n.language },
        }),
      ),
    onSuccess: (response) => {
      setChallenge(response);
      setResendAt(Date.now() + response.resendAfterSeconds * 1000);
      setCode('');
      setError(null);
      setStep('code');
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const verify = useMutation({
    mutationFn: () =>
      unwrap(
        api.identity.POST('/api/identity/auth/otp/verify', {
          body: {
            challengeId: challenge!.challengeId,
            code: code.trim(),
            languageCode: i18n.language,
            deviceName: Constants.deviceName ?? `${Platform.OS} phone`,
          },
        }),
      ),
    onSuccess: (response) => {
      signIn(response);
      setError(null);
      if (!response.user.fullName) {
        setStep('name');
      } else {
        router.back();
      }
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  const saveName = useMutation({
    mutationFn: () =>
      unwrap(
        api.identity.PUT('/api/identity/me', {
          body: { fullName: name.trim(), email: null, languageCode: i18n.language },
        }),
      ),
    onSuccess: (profile) => {
      const user = useSession.getState().user;
      if (user) setUser({ ...user, fullName: profile.fullName ?? null });
      router.back();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function sendCode() {
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setError(t('validation.phone'));
      return;
    }
    request.mutate(normalized);
  }

  return (
    <Screen>
      <View style={styles.intro}>
        <Text variant="heading">{step === 'name' ? t('auth.nameTitle') : t('auth.heading')}</Text>
        <Text muted>
          {step === 'phone' && t('auth.phoneIntro')}
          {step === 'code' &&
            challenge &&
            t('auth.codeIntro', { phone: displayPhone(challenge.phoneNumber), length: challenge.codeLength })}
          {step === 'name' && t('auth.nameIntro')}
        </Text>
      </View>

      {step === 'phone' && (
        <>
          <TextField
            label={t('auth.mobile')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            placeholder="077 123 4567"
            autoFocus
            onSubmitEditing={sendCode}
            testID="phone"
          />
          {error !== null && <ErrorText text={error} />}
          <Button
            title={t('auth.sendCode')}
            onPress={sendCode}
            loading={request.isPending}
            testID="send-code"
          />
        </>
      )}

      {step === 'code' && challenge && (
        <>
          <TextField
            label={t('auth.code')}
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, challenge.codeLength))}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            maxLength={challenge.codeLength}
            autoFocus
            style={styles.code}
            testID="code"
          />
          {error !== null && <ErrorText text={error} />}
          <Button
            title={t('auth.verify')}
            onPress={() => verify.mutate()}
            disabled={code.length !== challenge.codeLength}
            loading={verify.isPending}
            testID="verify"
          />
          <View style={styles.row}>
            <Button variant="ghost" compact title={t('auth.changeNumber')} onPress={() => setStep('phone')} />
            <Button
              variant="ghost"
              compact
              title={
                resendIn > 0 ? t('auth.resendIn', { time: formatCountdown(resendIn) }) : t('auth.resend')
              }
              disabled={resendIn > 0}
              loading={request.isPending}
              onPress={() => request.mutate(challenge.phoneNumber)}
            />
          </View>
        </>
      )}

      {step === 'name' && (
        <>
          <TextField
            label={t('checkout.fullName')}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            autoComplete="name"
            autoFocus
            testID="name"
          />
          {error !== null && <ErrorText text={error} />}
          <Button
            title={t('common.save')}
            onPress={() => saveName.mutate()}
            disabled={name.trim().length < 2}
            loading={saveName.isPending}
          />
          <Button variant="ghost" title={t('auth.skip')} onPress={() => router.back()} />
        </>
      )}

      <Text variant="caption" center>
        {t('auth.terms')}
      </Text>
    </Screen>
  );
}

function ErrorText({ text }: { text: string }) {
  return (
    <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  code: { fontSize: 28, letterSpacing: 8, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
});
