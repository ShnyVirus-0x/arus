import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { exportAllData, restoreAllData } from '@/data/repositories';
import { loadSettings, replaceSettings } from '@/data/settings';
import type { Settings, Transaction } from '@/domain/types';
import { createBackup, parseBackup } from '@/features/backup/backup';
import { transactionsToCsv } from '@/features/backup/csv';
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

/** Ekspor CSV lalu buka lembar Bagikan iOS (simpan ke Files, kirim ke Mac, dll). */
export async function exportCsv(txs: Transaction[], lookup: TransactionLookup): Promise<void> {
  const file = tempFile(`arus-transaksi-${dayKey(new Date())}.csv`);
  await file.write(transactionsToCsv(txs, lookup));
  await share(file, 'text/csv', 'public.comma-separated-values-text', 'Ekspor transaksi');
}

/** Cadangan lengkap (JSON). Foto struk tidak ikut; foto tercadang lewat cadangan iCloud perangkat. */
export async function exportBackup(settings: Settings): Promise<void> {
  const data = await exportAllData();
  const file = tempFile(`arus-cadangan-${dayKey(new Date())}.json`);
  await file.write(JSON.stringify(createBackup({ ...data, settings })));
  await share(file, 'application/json', 'public.json', 'Simpan cadangan Arus');
}

/** Pilih file cadangan, validasi ketat, lalu ganti seluruh data. null = dibatalkan. */
export async function pickBackup(): Promise<ReturnType<typeof parseBackup> | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'public.json'], copyToCacheDirectory: true });
  if (result.canceled || result.assets.length === 0) return null;
  const text = await new File(result.assets[0].uri).text();
  return parseBackup(text);
}

export async function applyBackup(backup: ReturnType<typeof parseBackup>): Promise<void> {
  await restoreAllData(backup);
  await replaceSettings(backup.settings);
  await loadSettings();
}
