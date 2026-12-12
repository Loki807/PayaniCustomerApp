import 'intl-pluralrules';
import { showPushesInForeground, usePushRegistration, usePushTaps, type PushData } from '@payani/core';
import { initI18n, isLanguage, pickLanguage } from '@payani/i18n';
import { colors } from '@payani/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { pushOptions, pushTarget } from '@/lib/push';
import { queryClient } from '@/lib/query';
import { storage, storageKeys } from '@/lib/storage';
import { useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';

void SplashScreen.preventAutoHideAsync();
showPushesInForeground();

async function start(): Promise<void> {
  const saved = await storage.get(storageKeys.language);
  const language = isLanguage(saved) ? saved : pickLanguage(getLocales().map((locale) => locale.languageTag));
  await initI18n(language);
  await Promise.all([useSession.getState().hydrate(), useSearch.getState().restore()]);
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    start()
      .catch(() => undefined)
      .finally(() => {
        setReady(true);
        void SplashScreen.hideAsync();
      });
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <AppStack />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppStack() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const signedIn = useSession((state) => state.status === 'signedIn');
  usePushRegistration({ ...pushOptions, signedIn, language: i18n.language });
  const openPush = useCallback(
    (data: PushData) => {
      const target = pushTarget(data);
      if (target && useSession.getState().status === 'signedIn') {
        router.push(target);
      }
    },
    [router],
  );
  usePushTaps(openPush);

  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.primaryDark,
        headerTitleStyle: { color: colors.text },
        headerStyle: { backgroundColor: colors.surface },
        contentStyle: { backgroundColor: colors.background },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('tabs.search') }} />
      <Stack.Screen name="sign-in" options={{ presentation: 'modal', title: t('auth.title') }} />
      <Stack.Screen name="stops" options={{ presentation: 'modal', title: t('stops.title') }} />
      <Stack.Screen name="results" options={{ title: t('results.title') }} />
      <Stack.Screen name="trip/[tripId]" options={{ title: t('trip.title') }} />
      <Stack.Screen name="checkout" options={{ title: t('checkout.title') }} />
      <Stack.Screen name="pay/[bookingId]" options={{ title: t('pay.title'), gestureEnabled: false }} />
      <Stack.Screen name="booking/[bookingId]" options={{ title: t('booking.title') }} />
      <Stack.Screen name="hire/new" options={{ title: t('hire.title') }} />
      <Stack.Screen name="hire/[requestId]" options={{ title: t('hire.requestTitle') }} />
      <Stack.Screen name="live/[tripId]" options={{ title: t('live.title') }} />
      <Stack.Screen name="passengers/index" options={{ title: t('passengers.title') }} />
      <Stack.Screen
        name="passengers/edit"
        options={{ presentation: 'modal', title: t('passengers.editTitle') }}
      />
    </Stack>
  );
}
