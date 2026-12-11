import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '@payani/ui';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isOwner } from '@/lib/roles';
import { useSession } from '@/stores/session';

export default function TabsLayout() {
  const { t } = useTranslation();
  const owner = useSession((state) => isOwner(state.user));
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('driver.tabs.today'),
          tabBarIcon: ({ color, size }) => <Ionicons name="bus-outline" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          // Quoting is the owner's decision; drivers only drive.
          href: owner ? undefined : null,
          title: t('driver.tabs.requests'),
          tabBarIcon: ({ color, size }) => <Ionicons name="pricetags-outline" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="schedules"
        options={{
          href: owner ? undefined : null,
          title: t('driver.tabs.schedules'),
          tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          href: owner ? undefined : null,
          title: t('driver.tabs.earnings'),
          tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t('driver.tabs.account'),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
