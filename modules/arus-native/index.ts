import { requireOptionalNativeModule } from 'expo';

export interface RecognizedLine {
  text: string;
  confidence: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PdfTextResult {
  locked: boolean;
  /** true bila password diberikan tetapi salah. */
  wrongPassword: boolean;
  text: string;
  pageCount: number;
}

interface ArusNativeModule {
  recognizeText(uri: string): Promise<RecognizedLine[]>;
  extractPdfText(uri: string, password: string | null): Promise<PdfTextResult>;
}

/**
 * null bila modul native tidak ada (mis. dijalankan di Expo Go atau Jest).
 * Pemanggil wajib menangani kasus ini dengan pesan yang jelas, bukan crash.
 */
export const ArusNative = requireOptionalNativeModule<ArusNativeModule>('ArusNative');
