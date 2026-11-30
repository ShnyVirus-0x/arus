import { File } from 'expo-file-system';

/** Baca teks file yang dipilih lewat DocumentPicker (salinan di cache aplikasi). */
export function readPickedText(uri: string): Promise<string> {
  return new File(uri).text();
}

/** Hapus salinan sementara di cache; file asli pengguna tidak tersentuh. */
export function discardPicked(uri: string): void {
  const file = new File(uri);
  if (file.exists) file.delete();
}
