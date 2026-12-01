import { vendorUrl } from '@/lib/web';

import type { PdfTextResult } from '../../modules/arus-native';

interface TextItem {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  PasswordResponses: { NEED_PASSWORD: number; INCORRECT_PASSWORD: number };
  getDocument(src: { data: Uint8Array; password?: string }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: TextItem[] }> }>;
    }>;
    /** Melepas dokumen & worker. Di pdf.js terbaru hanya ada di loading task, bukan di dokumen. */
    destroy(): Promise<void>;
  };
}

let lib: Promise<PdfJs> | null = null;

/** pdf.js adalah ES module; diimpor saat runtime dari /vendor (di luar bundel Metro). */
function loadPdfJs(): Promise<PdfJs> {
  // new Function: agar Metro tidak mencoba membundel import() ber-URL dinamis ini.
  const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<PdfJs>;
  lib ??= dynamicImport(vendorUrl('pdfjs/pdf.min.mjs'))
    .then((m) => {
      m.GlobalWorkerOptions.workerSrc = vendorUrl('pdfjs/pdf.worker.min.mjs');
      return m;
    })
    .catch((e) => {
      lib = null;
      throw e;
    });
  return lib;
}

/** Susun teks per baris visual berdasarkan posisi Y (mutasi bank berbentuk tabel). */
function toLines(items: TextItem[]): string[] {
  const rows = new Map<number, { x: number; s: string }[]>();
  for (const it of items) {
    if (!it.str.trim()) continue;
    const y = Math.round(it.transform[5] / 3) * 3; // toleransi beberapa titik
    const x = it.transform[4];
    rows.set(y, [...(rows.get(y) ?? []), { x, s: it.str }]);
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0]) // koordinat PDF: Y besar = atas halaman
    .map(([, parts]) => parts.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join('  '));
}

export async function extractPdfText(uri: string, password: string | null = null): Promise<PdfTextResult> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await (await fetch(uri)).arrayBuffer());
  const task = pdfjs.getDocument({ data, ...(password ? { password } : {}) });
  try {
    const doc = await task.promise;
    const lines: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      lines.push(...toLines((await page.getTextContent()).items));
    }
    return { locked: false, wrongPassword: false, text: lines.join('\n'), pageCount: doc.numPages };
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === 'PasswordException') {
      return { locked: true, wrongPassword: err.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD, text: '', pageCount: 0 };
    }
    throw e;
  } finally {
    // Selalu lepas (juga saat password salah) agar memori & worker tidak menumpuk di iPhone.
    task.destroy().catch(() => undefined);
  }
}
