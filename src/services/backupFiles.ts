import { getRandomBytes } from 'expo-crypto';

import { exportAllData, restoreAllData } from '@/data/repositories';
import { loadSettings, replaceSettings } from '@/data/settings';
import type { Settings, Transaction } from '@/domain/types';
import { createBackup, parseBackup, type BackupFile } from '@/features/backup/backup';
import { transactionsToCsv } from '@/features/backup/csv';
import { decryptBackup, encryptBackup, isEncryptedBackup } from '@/features/backup/encryption';
import type { TransactionLookup } from '@/features/transactions/grouping';
import { dayKey } from '@/lib/date';

import { pickTextFile, shareTextFile } from './fileIO';

/** Ekspor CSV lalu buka lembar Bagikan (simpan ke Files, kirim ke Mac, dll). */
export async function exportCsv(txs: Transaction[], lookup: TransactionLookup): Promise<void> {
  await shareTextFile(`arus-transaksi-${dayKey(new Date())}.csv`, transactionsToCsv(txs, lookup), 'text/csv', 'public.comma-separated-values-text', 'Ekspor transaksi');
}

/** Cadangan lengkap, dienkripsi AES-256-GCM dengan password. Foto struk tidak ikut. */
export async function exportBackup(settings: Settings, password: string): Promise<void> {
  const data = await exportAllData();
  const plain = JSON.stringify(createBackup({ ...data, settings }));
  const encrypted = await encryptBackup(plain, password, getRandomBytes);
  await shareTextFile(`arus-cadangan-${dayKey(new Date())}.arus.json`, encrypted, 'application/json', 'public.json', 'Simpan cadangan Arus');
}

export type PickedBackup = { kind: 'plain'; backup: BackupFile } | { kind: 'encrypted'; text: string };

/** Pilih file cadangan. Cadangan lama (tanpa enkripsi) tetap bisa dipulihkan. null = dibatalkan. */
export async function pickBackup(): Promise<PickedBackup | null> {
  const text = await pickTextFile(['application/json', 'public.json', '.json']);
  if (text === null) return null;
  return isEncryptedBackup(text) ? { kind: 'encrypted', text } : { kind: 'plain', backup: parseBackup(text) };
}

export async function decryptPickedBackup(text: string, password: string): Promise<BackupFile> {
  return parseBackup(await decryptBackup(text, password));
}

export async function applyBackup(backup: BackupFile): Promise<void> {
  await restoreAllData(backup);
  await replaceSettings(backup.settings);
  await loadSettings();
}
