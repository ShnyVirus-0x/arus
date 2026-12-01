import { kvGet, kvSet } from '@/data/repositories';

/**
 * Password PDF e-Statement yang diingat SECARA LOKAL di perangkat ini.
 *
 * - Disimpan di database lokal aplikasi (iPhone / IndexedDB Safari), tidak pernah dikirim ke
 *   server mana pun dan tidak ada di kode/GitHub.
 * - Kunci berawalan "secret." TIDAK ikut ke file cadangan maupun ekspor CSV (cadangan hanya
 *   berisi tabel data + pengaturan), jadi tidak bocor lewat file yang dibagikan.
 * - Hanya disimpan setelah terbukti membuka PDF dan atas persetujuan pengguna.
 */
const KEY = 'secret.pdfPasswords';
const MAX_SAVED = 5;
const MAX_LENGTH = 128;

const isValid = (p: unknown): p is string => typeof p === 'string' && p.length > 0 && p.length <= MAX_LENGTH;

export async function getSavedPdfPasswords(): Promise<string[]> {
  const v = await kvGet<unknown>(KEY);
  return Array.isArray(v) ? v.filter(isValid).slice(0, MAX_SAVED) : [];
}

export async function savePdfPassword(password: string): Promise<void> {
  if (!isValid(password)) return;
  const list = await getSavedPdfPasswords();
  await kvSet(KEY, [password, ...list.filter((p) => p !== password)].slice(0, MAX_SAVED));
}

export async function clearPdfPasswords(): Promise<void> {
  await kvSet(KEY, []);
}

export interface PdfOpenResult {
  locked: boolean;
}

export type AskReason = 'locked' | 'wrong' | 'saved-failed';

export interface UnlockOutcome<R extends PdfOpenResult> {
  result: R;
  /** Password yang diketik pengguna dan berhasil (kandidat untuk disimpan). */
  typed: string | null;
  usedSaved: boolean;
}

/**
 * Buka PDF: tanpa password → password tersimpan → tanya pengguna (maks. `maxAttempts`).
 * Setiap ketikan juga dicoba versi tanpa spasi di awal/akhir (sering terbawa saat menempel).
 * Mengembalikan null bila pengguna membatalkan.
 */
export async function unlockPdf<R extends PdfOpenResult>(
  open: (password: string | null) => Promise<R>,
  saved: readonly string[],
  ask: (reason: AskReason) => Promise<string | null>,
  maxAttempts = 3,
): Promise<UnlockOutcome<R> | null> {
  let result = await open(null);
  if (!result.locked) return { result, typed: null, usedSaved: false };

  for (const pw of saved) {
    result = await open(pw);
    if (!result.locked) return { result, typed: null, usedSaved: true };
  }

  let reason: AskReason = saved.length ? 'saved-failed' : 'locked';
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const typed = await ask(reason);
    if (typed === null) return null;
    for (const candidate of [...new Set([typed, typed.trim()])].filter(Boolean)) {
      result = await open(candidate);
      if (!result.locked) return { result, typed: candidate, usedSaved: false };
    }
    reason = 'wrong';
  }
  return { result, typed: null, usedSaved: false };
}
