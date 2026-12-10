import 'intl-pluralrules';
import { showPushesInForeground, usePushRegistration } from '@payani/core';
import { initI18n, isLanguage, pickLanguage } from '@payani/i18n';
import { colors } from '@payani/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Importing gps defines the background GPS task when the bundle loads, as the OS may start the app only to run it.
import { restoreTripGps } from '@/lib/gps';
import { pushOptions } from '@/lib/push';
import { queryClient } from '@/lib/query';
import { canUseDriverApp } from '@/lib/roles';
import { storage, storageKeys } from '@/lib/storage';
import { useSession } from '@/stores/session';

void SplashScreen.preventAutoHideAsync();
showPushesInForeground();

async function start(): Promise<void> {
  const saved = await storage.get(storageKeys.language);
  const language = isLanguage(saved) ? saved : pickLanguage(getLocales().map((locale) => locale.languageTag));
  await initI18n(language);
  await useSession.getState().hydrate();
  await restoreTripGps();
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
  const signedIn = useSession((state) => state.status === 'signedIn');
  const allowed = useSession((state) => state.status === 'signedIn' && canUseDriverApp(state.user));
  usePushRegistration({ ...pushOptions, session: useSession, language: i18n.language });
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
      <Stack.Protected guard={allowed}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('driver.tabs.today') }} />
        <Stack.Screen name="trip/[tripId]" options={{ title: t('driver.trip.title') }} />
        <Stack.Screen
          name="scan/[tripId]"
          options={{ title: t('driver.scan.title'), presentation: 'fullScreenModal' }}
        />
        <Stack.Screen name="job/[bookingId]" options={{ title: t('driver.job.title') }} />
        <Stack.Screen name="request/[requestId]" options={{ title: t('driver.request.title') }} />
        <Stack.Screen name="schedule/[scheduleId]" options={{ title: t('driver.schedules.title') }} />
        <Stack.Screen name="payout/[payoutId]" options={{ title: t('driver.payouts.title') }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !allowed}>
        <Stack.Screen name="onboarding" options={{ title: t('driver.onboarding.title') }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="business/profile" options={{ title: t('driver.business.profile') }} />
        <Stack.Screen name="business/bank" options={{ title: t('driver.business.bank') }} />
        <Stack.Screen name="business/documents" options={{ title: t('driver.documents.title') }} />
        <Stack.Screen name="business/vehicles" options={{ title: t('driver.business.vehicles') }} />
        <Stack.Screen name="business/vehicle-new" options={{ title: t('driver.vehicles.add') }} />
        <Stack.Screen name="business/drivers" options={{ title: t('driver.business.drivers') }} />
        <Stack.Screen name="business/driver-new" options={{ title: t('driver.drivers.add') }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ title: t('auth.title') }} />
      </Stack.Protected>
    </Stack>
  );
}
