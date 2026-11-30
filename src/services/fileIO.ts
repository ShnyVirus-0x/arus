import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Simpan teks ke file sementara lalu buka lembar Bagikan iOS (Files, AirDrop, dll.).
 * File sementara berisi data keuangan dihapus setelah lembar ditutup.
 */
export async function shareTextFile(name: string, content: string, mimeType: string, uti: string, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Fitur berbagi tidak tersedia di perangkat ini.');
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  await file.write(content);
  try {
    await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: title });
  } finally {
    if (file.exists) file.delete();
  }
}

/** Pilih satu file teks; null bila dibatalkan. Salinan cache dihapus setelah dibaca. */
export async function pickTextFile(types: string[]): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  if (result.canceled || result.assets.length === 0) return null;
  const picked = new File(result.assets[0].uri);
  try {
    return await picked.text();
  } finally {
    if (picked.exists) picked.delete();
  }
}
