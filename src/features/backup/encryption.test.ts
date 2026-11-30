import { decryptBackup, DecryptError, encryptBackup, fromBase64, isEncryptedBackup, toBase64, utf8Decode, utf8Encode } from './encryption';

const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const PLAIN = JSON.stringify({ format: 'arus-backup', note: 'Gaji Rp 8.500.000 · ünïcödé' });

describe('base64', () => {
  // Vektor uji RFC 4648 §10.
  it.each([
    ['', ''],
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ])('%j → %s', (text, b64) => {
    const bytes = utf8Encode(text);
    expect(toBase64(bytes)).toBe(b64);
    expect(Array.from(fromBase64(b64))).toEqual(Array.from(bytes));
  });
  it('round-trip byte biner', () => {
    const b = new Uint8Array([255, 0, 128, 7, 9]);
    expect(Array.from(fromBase64(toBase64(b)))).toEqual([255, 0, 128, 7, 9]);
  });
});

describe('utf8', () => {
  it.each(['', 'abc', 'Rp 8.500.000 · ünïcödé', '日本語', '💸🏦', '\u0000x'])('sama dengan TextEncoder untuk %j', (t) => {
    expect(Array.from(utf8Encode(t))).toEqual(Array.from(new TextEncoder().encode(t)));
    expect(utf8Decode(utf8Encode(t))).toBe(t);
  });
  it('menolak byte UTF-8 tidak valid', () => {
    expect(() => utf8Decode(new Uint8Array([0xc3]))).toThrow(DecryptError);
    expect(() => utf8Decode(new Uint8Array([0xff]))).toThrow(DecryptError);
  });
});

describe('encryptBackup / decryptBackup', () => {
  jest.setTimeout(30_000);

  it('round-trip dan isi file tidak memuat teks asli', async () => {
    const enc = await encryptBackup(PLAIN, 'rahasia-panjang', randomBytes);
    expect(isEncryptedBackup(enc)).toBe(true);
    expect(enc).not.toContain('8.500.000');
    expect(await decryptBackup(enc, 'rahasia-panjang')).toBe(PLAIN);
  });

  it('salt & nonce acak: enkripsi dua kali menghasilkan file berbeda', async () => {
    const a = await encryptBackup(PLAIN, 'rahasia-panjang', randomBytes);
    const b = await encryptBackup(PLAIN, 'rahasia-panjang', randomBytes);
    expect(a).not.toBe(b);
  });

  it('password salah ditolak', async () => {
    const enc = await encryptBackup(PLAIN, 'rahasia-panjang', randomBytes);
    await expect(decryptBackup(enc, 'rahasia-salah!')).rejects.toThrow('Password salah');
  });

  it('file yang diubah satu byte ditolak (autentikasi GCM)', async () => {
    const file = JSON.parse(await encryptBackup(PLAIN, 'rahasia-panjang', randomBytes));
    const data = fromBase64(file.data);
    data[5] ^= 1;
    file.data = toBase64(data);
    await expect(decryptBackup(JSON.stringify(file), 'rahasia-panjang')).rejects.toThrow(DecryptError);
  });

  it('menolak password pendek dan parameter KDF berbahaya', async () => {
    await expect(encryptBackup(PLAIN, 'pendek', randomBytes)).rejects.toThrow('minimal 8');
    const file = JSON.parse(await encryptBackup(PLAIN, 'rahasia-panjang', randomBytes));
    file.kdf.N = 2 ** 24; // ~16 GB memori
    await expect(decryptBackup(JSON.stringify(file), 'rahasia-panjang')).rejects.toThrow('Parameter');
  });

  it('isEncryptedBackup untuk file biasa', () => {
    expect(isEncryptedBackup(PLAIN)).toBe(false);
    expect(isEncryptedBackup('bukan json')).toBe(false);
  });
});
