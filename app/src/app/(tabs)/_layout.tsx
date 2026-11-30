import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePalette } from '@/constants/theme';
import { repo, useProfile } from '@/data';
import { useApp } from '@/i18n';
import { Icon, type IconName } from '@/ui/kit';

export default function TabsLayout() {
  const { t, mode } = useApp();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const owner = mode === 'owner';
  const { data: profile } = useProfile();
  const { data: requests } = useQuery({
    queryKey: ['requests', profile?.id],
    queryFn: () => repo.listPendingRequests(),
    enabled: owner && !!profile,
    refetchInterval: 30_000,
  });

  const icon = (name: IconName) =>
    function TabIcon({ focused }: { focused: boolean }) {
      return <Icon name={name} size={24} tone={focused ? 'primary' : 'muted'} />;
    };
  // A tab with href null stays routable but is not shown in the bar.
  const show = (visible: boolean) => (visible ? {} : { href: null });

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.line,
          height: 72 + insets.bottom,
          paddingTop: 6,
          paddingBottom: 6 + insets.bottom,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: t('tab_explore'), tabBarIcon: icon('football-outline'), ...show(!owner) }}
      />
      <Tabs.Screen
        name="bookings"
        options={{ title: t('tab_bookings'), tabBarIcon: icon('calendar-outline'), ...show(!owner) }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: t('tab_schedule'),
          tabBarIcon: icon('calendar-outline'),
          tabBarBadge: owner && requests?.length ? requests.length : undefined,
          ...show(owner),
        }}
      />
      <Tabs.Screen
        name="venue"
        options={{ title: t('tab_venue'), tabBarIcon: icon('business-outline'), ...show(owner) }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tab_profile'), tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
