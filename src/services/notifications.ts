import * as Notifications from 'expo-notifications';

import type { Bill } from '@/domain/types';
import { billReminders } from '@/features/plans/bills';
import { formatRupiah } from '@/lib/money';

const PREFIX = 'bill:';

/** Notifikasi tetap tampil sebagai banner walau aplikasi sedang dibuka. */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
  return asked.granted;
}

/**
 * Jadwal ulang semua pengingat tagihan: hapus yang lama (berawalan "bill:"), lalu buat baru.
 * Idempoten, jadi aman dipanggil setiap kali data tagihan berubah atau aplikasi dibuka.
 */
export async function syncBillReminders(bills: Bill[], enabled: boolean, now: Date = new Date()): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!enabled) return;

  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;

  // iOS membatasi 64 notifikasi terjadwal per aplikasi; ambil yang paling dekat.
  const reminders = billReminders(bills, now, (n) => formatRupiah(n))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 60);
  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: r.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date },
    });
  }
}

export const NOTIFICATIONS_SUPPORTED = true;
