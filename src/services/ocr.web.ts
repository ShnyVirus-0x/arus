import { groupIntoRows, type OcrLine } from '@/features/import/ocrRows';
import { loadScript, vendorUrl } from '@/lib/web';

export class NativeUnavailableError extends Error {}

interface TesseractLine {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
interface TesseractWorker {
  recognize(
    image: HTMLCanvasElement,
    options?: object,
    output?: { blocks: boolean; text: boolean },
  ): Promise<{ data: { blocks: { paragraphs: { lines: TesseractLine[] }[] }[] | null } }>;
}
declare global {
  interface Window {
    Tesseract?: { createWorker(langs: string, oem: number, options: object): Promise<TesseractWorker> };
  }
}

let worker: Promise<TesseractWorker> | null = null;

/** Worker OCR dibuat sekali lalu dipakai ulang (memuat model ±8 MB, tersimpan di cache setelahnya). */
function getWorker(): Promise<TesseractWorker> {
  worker ??= (async () => {
    await loadScript(vendorUrl('tesseract/tesseract.min.js'));
    if (!window.Tesseract) throw new Error('Mesin OCR gagal dimuat.');
    return window.Tesseract.createWorker('ind', 1 /* LSTM_ONLY */, {
      workerPath: vendorUrl('tesseract/worker.min.js'),
      corePath: vendorUrl('tesseract/core'),
      langPath: vendorUrl('tesseract/lang'),
      gzip: true,
      workerBlobURL: false,
    });
  })().catch((e) => {
    worker = null;
    throw e;
  });
  return worker;
}

/**
 * Pra-proses foto struk: skala abu-abu + peregangan kontras. Struk thermal yang pudar
 * jadi jauh lebih terbaca oleh Tesseract.
 */
async function preprocess(uri: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = uri;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;

  let min = 255;
  let max = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const range = Math.max(1, max - min);
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.min(255, Math.max(0, ((px[i] - min) / range) * 255));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** OCR di browser (Tesseract, model bahasa Indonesia). Tidak ada gambar yang dikirim ke internet. */
export async function recognizeLines(imageUri: string): Promise<string[]> {
  const [w, canvas] = await Promise.all([getWorker(), preprocess(imageUri)]);
  const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
  const lines: OcrLine[] = (data.blocks ?? [])
    .flatMap((b) => b.paragraphs)
    .flatMap((p) => p.lines)
    .filter((l) => l.confidence >= 30 && l.text.trim())
    .map((l) => ({
      text: l.text.trim(),
      frame: { left: l.bbox.x0, top: l.bbox.y0, width: l.bbox.x1 - l.bbox.x0, height: l.bbox.y1 - l.bbox.y0 },
    }));
  return groupIntoRows(lines);
}
