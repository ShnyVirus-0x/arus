import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Penyimpanan foto struk di folder dokumen aplikasi (ikut cadangan iCloud perangkat).
 * Database menyimpan NAMA FILE saja, bukan path absolut: path container aplikasi iOS
 * bisa berubah setelah update/restore, sehingga path absolut di DB akan rusak.
 */
const dir = () => new Directory(Paths.document, 'receipts');

/** Perkecil foto ke lebar maks 1600 px & JPEG 80%: OCR tetap akurat, penyimpanan hemat. */
export async function prepareImage(uri: string, width: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (width > 1600) context.resize({ width: 1600 });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return result.uri;
}

export async function saveReceiptImage(tempUri: string): Promise<string> {
  const folder = dir();
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  const fileName = `${randomUUID()}.jpg`;
  await new File(tempUri).copy(new File(folder, fileName));
  return fileName;
}

export function receiptUri(fileName: string): string {
  return new File(dir(), fileName).uri;
}

export function deleteReceiptImage(fileName: string | null): void {
  if (!fileName || !/^[\w-]+\.jpg$/.test(fileName)) return; // tolak path traversal
  const file = new File(dir(), fileName);
  if (file.exists) file.delete();
}

/** URL tampilan foto struk. (Versi web memuatnya dari IndexedDB secara asinkron.) */
export function useReceiptUri(fileName: string | null): string | null {
  return fileName ? receiptUri(fileName) : null;
}
