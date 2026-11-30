import { idbGet, idbPut, loadScript, requestPersistentStorage, vendorUrl } from '@/lib/web';

import { createSqlJsDatabase, type SqlJsDatabase } from './sqljs';
import type { SqlDatabase } from './types';

type SqlJsStatic = { Database: new (data?: Uint8Array) => SqlJsDatabase };
declare global {
  interface Window {
    initSqlJs?: (config: { locateFile: (file: string) => string }) => Promise<SqlJsStatic>;
  }
}

const KEY = 'arus.sqlite';
const SAVE_DELAY_MS = 250;

/**
 * PWA: SQLite (WebAssembly) di memori, disimpan utuh ke IndexedDB setelah setiap penulisan.
 * Ukuran data pribadi (ribuan transaksi) hanya ratusan KB, jadi simpan-ulang penuh tetap cepat.
 */
export async function openDatabase(): Promise<SqlDatabase> {
  await loadScript(vendorUrl('sql-wasm-browser.js'));
  if (!window.initSqlJs) throw new Error('Mesin database gagal dimuat.');
  const SQL = await window.initSqlJs({ locateFile: (file) => vendorUrl(file) });

  const saved = await idbGet<Uint8Array>('database', KEY);
  const conn = new SQL.Database(saved ?? undefined);
  void requestPersistentStorage();

  // Simpan dengan jeda singkat agar banyak penulisan beruntun = satu kali simpan.
  let timer: ReturnType<typeof setTimeout> | null = null;
  let saving: Promise<void> = Promise.resolve();
  const saveNow = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const bytes = conn.export();
    saving = saving
      .then(() => idbPut('database', KEY, bytes))
      .catch((e) => console.error('[db] gagal menyimpan', e));
    return saving;
  };
  const scheduleSave = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(saveNow, SAVE_DELAY_MS);
  };

  // Saat aplikasi ditutup/dipindah ke latar belakang, simpan segera tanpa menunggu jeda.
  const flush = () => {
    if (timer) void saveNow();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  window.addEventListener('pagehide', flush);

  return createSqlJsDatabase(conn, () => crypto.randomUUID(), scheduleSave);
}
