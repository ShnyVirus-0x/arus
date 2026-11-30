import { gcm } from '@noble/ciphers/aes.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';

/**
 * Enkripsi file cadangan dengan password.
 *
 * - Kunci: scrypt(password, salt acak 16 byte) → 32 byte. scrypt sengaja lambat & boros memori
 *   sehingga menebak password dengan brute force jadi mahal.
 * - Cipher: AES-256-GCM dengan nonce acak 12 byte. GCM juga mengautentikasi data: file yang
 *   diubah atau password yang salah PASTI ditolak, tidak menghasilkan data rusak diam-diam.
 * - Parameter KDF disimpan di file agar bisa dinaikkan di versi mendatang tanpa merusak file lama.
 *
 * Password tidak disimpan di mana pun. Lupa password = cadangan tidak bisa dibuka.
 */
export const ENCRYPTED_FORMAT = 'arus-backup-encrypted';
export const MIN_PASSWORD_LENGTH = 8;

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 } as const;
// Batas atas parameter dari file: mencegah file jahat membuat HP kehabisan memori.
const MAX_N = 2 ** 18;

export interface EncryptedBackupFile {
  format: typeof ENCRYPTED_FORMAT;
  version: 1;
  kdf: { name: 'scrypt'; N: number; r: number; p: number; salt: string };
  cipher: 'aes-256-gcm';
  nonce: string;
  data: string;
}

export class DecryptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DecryptError';
  }
}

export type RandomBytes = (n: number) => Uint8Array;

// ---------- base64 tanpa Buffer/atob (tidak dijamin ada di semua runtime) ----------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(clean)) throw new DecryptError('File cadangan rusak (base64 tidak valid).');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let j = 0;
  for (const ch of clean) {
    buffer = (buffer << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[j++] = (buffer >> bits) & 0xff;
    }
  }
  return out.subarray(0, j);
}

// ---------- UTF-8 tanpa TextEncoder/TextDecoder (dukungan Hermes berbeda antar versi) ----------
export function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return Uint8Array.from(out);
}

export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  let chunk: number[] = [];
  const flush = () => {
    out += String.fromCodePoint(...chunk);
    chunk = [];
  };
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    const len = b < 0x80 ? 1 : b >> 5 === 6 ? 2 : b >> 4 === 14 ? 3 : b >> 3 === 30 ? 4 : 0;
    if (len === 0 || i + len > bytes.length) throw new DecryptError('Isi cadangan bukan teks UTF-8 yang valid.');
    let cp = len === 1 ? b : b & (0xff >> (len + 1));
    for (let k = 1; k < len; k++) {
      const c = bytes[i + k];
      if (c >> 6 !== 2) throw new DecryptError('Isi cadangan bukan teks UTF-8 yang valid.');
      cp = (cp << 6) | (c & 63);
    }
    chunk.push(cp);
    if (chunk.length >= 4096) flush();
    i += len;
  }
  flush();
  return out;
}

export function isEncryptedBackup(json: string): boolean {
  try {
    const raw = JSON.parse(json) as { format?: unknown };
    return raw?.format === ENCRYPTED_FORMAT;
  } catch {
    return false;
  }
}

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`;
  return null;
}

export async function encryptBackup(plainJson: string, password: string, randomBytes: RandomBytes): Promise<string> {
  const problem = validatePassword(password);
  if (problem) throw new DecryptError(problem);

  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const key = await scryptAsync(utf8Encode(password.normalize('NFKC')), salt, SCRYPT);
  try {
    const data = gcm(key, nonce).encrypt(utf8Encode(plainJson));
    const file: EncryptedBackupFile = {
      format: ENCRYPTED_FORMAT,
      version: 1,
      kdf: { name: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: toBase64(salt) },
      cipher: 'aes-256-gcm',
      nonce: toBase64(nonce),
      data: toBase64(data),
    };
    return JSON.stringify(file);
  } finally {
    key.fill(0); // hapus kunci dari memori secepatnya
  }
}

export async function decryptBackup(fileJson: string, password: string): Promise<string> {
  let file: EncryptedBackupFile;
  try {
    file = JSON.parse(fileJson) as EncryptedBackupFile;
  } catch {
    throw new DecryptError('File bukan JSON yang valid.');
  }
  if (file.format !== ENCRYPTED_FORMAT || file.version !== 1 || file.cipher !== 'aes-256-gcm' || file.kdf?.name !== 'scrypt') {
    throw new DecryptError('Format cadangan terenkripsi tidak dikenal.');
  }
  const { N, r, p } = file.kdf;
  const validN = Number.isInteger(N) && N >= 2 ** 14 && N <= MAX_N && (N & (N - 1)) === 0;
  if (!validN || r !== 8 || !Number.isInteger(p) || p < 1 || p > 4) throw new DecryptError('Parameter enkripsi tidak valid.');

  const salt = fromBase64(file.kdf.salt);
  const nonce = fromBase64(file.nonce);
  if (salt.length !== 16 || nonce.length !== 12) throw new DecryptError('File cadangan rusak.');

  const key = await scryptAsync(utf8Encode(password.normalize('NFKC')), salt, { N, r, p, dkLen: 32 });
  try {
    const plain = gcm(key, nonce).decrypt(fromBase64(file.data));
    return utf8Decode(plain);
  } catch {
    // GCM gagal autentikasi: password salah ATAU file diubah. Sengaja tidak dibedakan.
    throw new DecryptError('Password salah atau file cadangan rusak.');
  } finally {
    key.fill(0);
  }
}
