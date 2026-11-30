import type { Bill } from '@/domain/types';

/**
 * PWA: iOS tidak mengizinkan web app menjadwalkan notifikasi lokal (hanya web push
 * yang butuh server). Pengingat tagihan tampil di dalam aplikasi (kartu Beranda).
 */
export const NOTIFICATIONS_SUPPORTED = false;

export function configureNotifications(): void {}

export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}

export async function syncBillReminders(_bills: Bill[], _enabled: boolean): Promise<void> {}
