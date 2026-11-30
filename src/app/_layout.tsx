import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ensureSeeded } from '@/data/seed';
import { loadSettings } from '@/data/settings';
import { colors, type } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

type Boot = { state: 'loading' } | { state: 'ready' } | { state: 'error'; message: string };

export default function RootLayout() {
  const [boot, setBoot] = useState<Boot>({ state: 'loading' });

  useEffect(() => {
    Promise.all([ensureSeeded(), loadSettings()])
      .then(() => setBoot({ state: 'ready' }))
      .catch((error: unknown) => {
        console.error('[boot]', error);
        setBoot({ state: 'error', message: error instanceof Error ? error.message : String(error) });
      })
      .finally(() => SplashScreen.hideAsync());
  }, []);

  if (boot.state === 'loading') return null; // splash screen masih tampil

  if (boot.state === 'error') {
    return (
      <View style={styles.error}>
        <Text style={[type.title, { color: colors.text }]}>Database gagal dibuka</Text>
        <Text style={[type.body, { color: colors.textMuted, textAlign: 'center' }]}>
          Data Anda tidak dihapus. Tutup lalu buka lagi aplikasi. Jika masih gagal, hubungi pengembang dengan pesan
          ini:
        </Text>
        <Text selectable style={[type.caption, { color: colors.danger }]}>
          {boot.message}
        </Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background },
});
