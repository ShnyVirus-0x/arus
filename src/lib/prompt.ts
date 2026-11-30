import { Alert } from 'react-native';

/**
 * Meminta angka rupiah lewat dialog bawaan iOS (Alert.prompt, khusus iOS).
 * Menerima "1.500.000", "1500000", atau "Rp 1.500.000". Resolve null bila dibatalkan.
 */
export function promptRupiah(title: string, message: string, initial = ''): Promise<number | null> {
  return new Promise((resolve) => {
    Alert.prompt(
      title,
      message,
      [
        { text: 'Batal', style: 'cancel', onPress: () => resolve(null) },
        {
          text: 'Simpan',
          onPress: (value?: string) => {
            const negative = /^\s*[-−]/.test(value ?? '');
            const digits = (value ?? '').replace(/\D/g, '');
            if (!digits) return resolve(null);
            const n = Number(digits);
            resolve(Number.isSafeInteger(n) ? (negative ? -n : n) : null);
          },
        },
      ],
      'plain-text',
      initial,
      'numbers-and-punctuation',
    );
  });
}

export function promptText(title: string, message: string, initial = ''): Promise<string | null> {
  return new Promise((resolve) => {
    Alert.prompt(
      title,
      message,
      [
        { text: 'Batal', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Simpan', onPress: (value?: string) => resolve((value ?? '').trim()) },
      ],
      'plain-text',
      initial,
    );
  });
}

/** Input password tersembunyi (secure-text). Tidak di-trim: spasi adalah bagian password. */
export function promptPassword(title: string, message: string, confirmLabel = 'Lanjut'): Promise<string | null> {
  return new Promise((resolve) => {
    Alert.prompt(
      title,
      message,
      [
        { text: 'Batal', style: 'cancel', onPress: () => resolve(null) },
        { text: confirmLabel, onPress: (value?: string) => resolve(value ?? '') },
      ],
      'secure-text',
    );
  });
}
