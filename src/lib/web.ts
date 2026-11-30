/**
 * Utilitas khusus web/PWA. Hanya dipanggil dari file *.web.ts(x).
 */
import Constants from 'expo-constants';

/** Prefix path situs, mis. "/arus" untuk GitHub Pages (experiments.baseUrl di app.json). */
export function basePath(): string {
  const base = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';
  return base.replace(/\/$/, '');
}

export const vendorUrl = (file: string) => `${basePath()}/vendor/${file}`;

const loaded = new Map<string, Promise<void>>();

/** Muat skrip pihak ketiga (dari folder /vendor milik aplikasi sendiri, bukan CDN) sekali saja. */
export function loadScript(src: string): Promise<void> {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        loaded.delete(src);
        reject(new Error(`Gagal memuat ${src}. Periksa koneksi lalu coba lagi.`));
      };
      document.head.appendChild(el);
    });
    loaded.set(src, p);
  }
  return p;
}

// ---------- IndexedDB (penyimpanan permanen di HP) ----------

const IDB_NAME = 'arus';
const IDB_VERSION = 1;
export type IdbStore = 'database' | 'receipts';

let idb: Promise<IDBDatabase> | null = null;

function openIdb(): Promise<IDBDatabase> {
  idb ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('database')) db.createObjectStore('database');
      if (!db.objectStoreNames.contains('receipts')) db.createObjectStore('receipts');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      idb = null;
      reject(req.error ?? new Error('IndexedDB tidak bisa dibuka.'));
    };
  });
  return idb;
}

function run<T>(store: IdbStore, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openIdb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        // Selesai saat transaksi IndexedDB benar-benar ter-commit, bukan sekadar request sukses.
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error ?? req.error);
        tx.onabort = () => reject(tx.error ?? new Error('Penyimpanan dibatalkan (mungkin penyimpanan HP penuh).'));
      }),
  );
}

export const idbGet = <T>(store: IdbStore, key: string) => run<T | undefined>(store, 'readonly', (s) => s.get(key));
export const idbPut = (store: IdbStore, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key)).then(() => undefined);
export const idbDelete = (store: IdbStore, key: string) => run(store, 'readwrite', (s) => s.delete(key)).then(() => undefined);

/** Minta browser tidak menghapus data otomatis saat ruang penyimpanan menipis. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
