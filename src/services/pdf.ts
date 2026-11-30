import { ArusNative, type PdfTextResult } from '../../modules/arus-native';

import { NativeUnavailableError } from './ocr';

/** Teks PDF per baris (PDFKit). Untuk PDF terkunci, panggil ulang dengan password. */
export async function extractPdfText(uri: string, password: string | null = null): Promise<PdfTextResult> {
  if (!ArusNative) throw new NativeUnavailableError();
  return ArusNative.extractPdfText(uri, password);
}
