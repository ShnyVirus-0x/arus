import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { observeBills } from '@/data/repositories';
import { ensureSeeded } from '@/data/seed';
import { loadSettings, useSettings } from '@/data/settings';
import { setDatabase } from '@/db';
import { openDatabase } from '@/db/openDatabase';
import { migrate } from '@/db/schema';
import type { Bill } from '@/domain/types';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { LockGate } from '@/services/LockGate';
import { configureNotifications, syncBillReminders } from '@/services/notifications';
import { DialogHost } from '@/ui/DialogHost';
import { colors, type } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
configureNotifications();

type Boot = { state: 'loading' } | { state: 'ready' } | { state: 'error'; message: string };

/** Urutan penting: buka DB → migrasi skema → data awal → pengaturan. */
async function bootApp(): Promise<void> {
  const database = await openDatabase();
  await migrate(database);
  setDatabase(database);
  await ensureSeeded();
  await loadSettings();
}

const EMPTY_BILLS: Bill[] = [];

/** Menjadwalkan ulang notifikasi tagihan setiap kali tagihan, pengaturan, atau hari berganti. */
function BillReminderSync() {
  const { billReminders } = useSettings();
  const today = useToday();
  const bills = useObservable(observeBills, [], EMPTY_BILLS);
  useEffect(() => {
    const timer = setTimeout(() => {
      syncBillReminders(bills, billReminders).catch((e) => console.warn('[reminders]', e));
    }, 500); // debounce: banyak perubahan beruntun = satu sinkronisasi
    return () => clearTimeout(timer);
  }, [bills, billReminders, today]);
  return null;
}

export default function RootLayout() {
  const [boot, setBoot] = useState<Boot>({ state: 'loading' });

  useEffect(() => {
    bootApp()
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
          Data Anda tidak dihapus. Tutup lalu buka lagi aplikasi. Jika masih gagal, hubungi pengembang dengan pesan ini:
        </Text>
        <Text selectable style={[type.caption, { color: colors.danger }]}>
          {boot.message}
        </Text>
      </View>
    );
  }

  return (
    <LockGate>
      <StatusBar style="dark" />
      <BillReminderSync />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: 'modal' }} />
        <Stack.Screen name="import" />
        <Stack.Screen name="budgets" />
        <Stack.Screen name="plans/index" />
        <Stack.Screen name="plans/bill" options={{ presentation: 'modal' }} />
        <Stack.Screen name="plans/goal" options={{ presentation: 'modal' }} />
        <Stack.Screen name="accounts/index" />
        <Stack.Screen name="accounts/form" options={{ presentation: 'modal' }} />
        <Stack.Screen name="categories/index" />
        <Stack.Screen name="categories/form" options={{ presentation: 'modal' }} />
      </Stack>
      <DialogHost />
    </LockGate>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background },
});
