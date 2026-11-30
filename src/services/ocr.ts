import { groupIntoRows } from '@/features/import/ocrRows';

import { ArusNative } from '../../modules/arus-native';

export class NativeUnavailableError extends Error {
  constructor() {
    super('Fitur ini butuh development build Arus (tidak tersedia di Expo Go).');
    this.name = 'NativeUnavailableError';
  }
}

/** OCR di perangkat dengan Apple Vision. Tidak ada gambar yang dikirim ke internet. */
export async function recognizeLines(imageUri: string): Promise<string[]> {
  if (!ArusNative) throw new NativeUnavailableError();
  const lines = await ArusNative.recognizeText(imageUri);
  return groupIntoRows(
    lines
      .filter((l) => l.confidence >= 0.3 && l.text.trim())
      .map((l) => ({ text: l.text, frame: { top: l.top, left: l.left, width: l.width, height: l.height } })),
  );
}
