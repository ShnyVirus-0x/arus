import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useState } from 'react';

import { idbDelete, idbGet, idbPut } from '@/lib/web';

/** Versi PWA: foto struk disimpan sebagai Blob di IndexedDB (bukan sistem file). */

export async function prepareImage(uri: string, width: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (width > 1600) context.resize({ width: 1600 });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return result.uri;
}

export async function saveReceiptImage(tempUri: string): Promise<string> {
  const blob = await (await fetch(tempUri)).blob();
  const fileName = `${crypto.randomUUID()}.jpg`;
  await idbPut('receipts', fileName, blob);
  return fileName;
}

export function deleteReceiptImage(fileName: string | null): void {
  if (!fileName || !/^[\w-]+\.jpg$/.test(fileName)) return;
  void idbDelete('receipts', fileName);
}

/** URL tampilan foto struk (object URL dari Blob), dilepas otomatis saat tidak dipakai. */
export function useReceiptUri(fileName: string | null): string | null {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    if (!fileName) return;
    let url: string | null = null;
    let alive = true;
    idbGet<Blob>('receipts', fileName).then((blob) => {
      if (!alive || !blob) return;
      url = URL.createObjectURL(blob);
      setUri(url);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileName]);
  return fileName ? uri : null;
}
