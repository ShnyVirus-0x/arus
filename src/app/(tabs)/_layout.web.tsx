import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/ui/Icon';
import { colors } from '@/ui/theme';

/** Tab bar versi web/PWA: tab bar JS yang ditata menyerupai tab bar iOS. */
export default function TabsLayout() {
  // Tinggi eksplisit: bawaan 48 px memotong label; insets.bottom = area garis home iPhone.
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: 'rgba(255,255,255,0.96)',
          borderTopColor: colors.border,
          height: 68 + insets.bottom,
          paddingTop: 4,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: ({ color }) => <Icon name="house.fill" size={24} color={color} /> }} />
      <Tabs.Screen name="transactions" options={{ title: 'Riwayat', tabBarIcon: ({ color }) => <Icon name="list.bullet" size={24} color={color} /> }} />
      <Tabs.Screen name="reports" options={{ title: 'Laporan', tabBarIcon: ({ color }) => <Icon name="chart.bar.fill" size={24} color={color} /> }} />
      <Tabs.Screen name="more" options={{ title: 'Lainnya', tabBarIcon: ({ color }) => <Icon name="square.grid.2x2.fill" size={24} color={color} /> }} />
    </Tabs>
  );
}
