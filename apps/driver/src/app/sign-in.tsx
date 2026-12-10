import { unwrap, type RequestOtpResponse } from '@payani/api';
import { displayPhone, errorMessage, formatCountdown, normalizePhone, useCountdown } from '@payani/core';
import { Button, colors, Screen, spacing, Text, TextField } from '@payani/ui';
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { canUseDriverApp } from '@/lib/roles';
import { useSession } from '@/stores/session';

type Step = 'phone' | 'code';

/** Phone + SMS code sign-in for owners and their drivers; other accounts are told to use the customer app. */
export default function SignInScreen() {
  const { t, i18n } = useTranslation();
  const signIn = useSession((state) => state.signIn);
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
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
    onSuccess: async (response) => {
      if (!canUseDriverApp(response.user)) {
        // Not an approved owner or driver: end this sign-in at once, so the session is not left open.
        await api.identity
          .POST('/api/identity/auth/logout', {
            body: { refreshToken: response.refreshToken, allDevices: false },
          })
          .catch(() => undefined);
        setError(t('driver.signIn.notFleet'));
        setStep('phone');
        return;
      }
      setError(null);
      // The protected stack moves to the trips once the session holds an owner or driver.
      signIn(response);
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
        <Text variant="heading">{t('driver.signIn.heading')}</Text>
        <Text muted>
          {step === 'phone' && t('driver.signIn.intro')}
          {step === 'code' &&
            challenge &&
            t('auth.codeIntro', { phone: displayPhone(challenge.phoneNumber), length: challenge.codeLength })}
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

      <Text variant="caption" center>
        {t('auth.terms')}
      </Text>
    </Screen>
  );
}

function ErrorText({ text }: { text: string }) {
  return (
    <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" testID="sign-in-error">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  code: { fontSize: 28, letterSpacing: 8, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
});
