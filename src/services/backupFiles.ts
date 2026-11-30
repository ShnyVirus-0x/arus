import { getRandomBytes } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { exportAllData, restoreAllData } from '@/data/repositories';
import { loadSettings, replaceSettings } from '@/data/settings';
import type { Settings, Transaction } from '@/domain/types';
import { createBackup, parseBackup, type BackupFile } from '@/features/backup/backup';
import { transactionsToCsv } from '@/features/backup/csv';
import { decryptBackup, encryptBackup, isEncryptedBackup } from '@/features/backup/encryption';
import type { TransactionLookup } from '@/features/transactions/grouping';
import { dayKey } from '@/lib/date';

async function share(file: File, mimeType: string, uti: string, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Fitur berbagi tidak tersedia di perangkat ini.');
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: title });
}

function tempFile(name: string): File {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
}

/** File sementara berisi data keuangan dihapus setelah lembar Bagikan ditutup. */
async function shareAndClean(file: File, mimeType: string, uti: string, title: string): Promise<void> {
  try {
    await share(file, mimeType, uti, title);
  } finally {
    if (file.exists) file.delete();
  }
}

/** Ekspor CSV lalu buka lembar Bagikan iOS (simpan ke Files, kirim ke Mac, dll). */
export async function exportCsv(txs: Transaction[], lookup: TransactionLookup): Promise<void> {
  const file = tempFile(`arus-transaksi-${dayKey(new Date())}.csv`);
  await file.write(transactionsToCsv(txs, lookup));
  await shareAndClean(file, 'text/csv', 'public.comma-separated-values-text', 'Ekspor transaksi');
}

/** Cadangan lengkap, dienkripsi AES-256-GCM dengan password. Foto struk tidak ikut. */
export async function exportBackup(settings: Settings, password: string): Promise<void> {
  const data = await exportAllData();
  const plain = JSON.stringify(createBackup({ ...data, settings }));
  const encrypted = await encryptBackup(plain, password, getRandomBytes);
  const file = tempFile(`arus-cadangan-${dayKey(new Date())}.arus.json`);
  await file.write(encrypted);
  await shareAndClean(file, 'application/json', 'public.json', 'Simpan cadangan Arus');
}

export type PickedBackup = { kind: 'plain'; backup: BackupFile } | { kind: 'encrypted'; text: string };

/** Pilih file cadangan. Cadangan lama (tanpa enkripsi) tetap bisa dipulihkan. null = dibatalkan. */
export async function pickBackup(): Promise<PickedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'public.json'], copyToCacheDirectory: true });
  if (result.canceled || result.assets.length === 0) return null;
  const picked = new File(result.assets[0].uri);
  try {
    const text = await picked.text();
    return isEncryptedBackup(text) ? { kind: 'encrypted', text } : { kind: 'plain', backup: parseBackup(text) };
  } finally {
    if (picked.exists) picked.delete(); // salinan di cache, bukan file asli pengguna
  }
}

export async function decryptPickedBackup(text: string, password: string): Promise<BackupFile> {
  return parseBackup(await decryptBackup(text, password));
}

export async function applyBackup(backup: BackupFile): Promise<void> {
  await restoreAllData(backup);
  await replaceSettings(backup.settings);
  await loadSettings();
}
