/**
 * Logika keypad nominal, dipisah dari UI agar bisa diuji.
 * State berupa string digit tanpa nol di depan, mis. "28000".
 */
export const MAX_DIGITS = 11; // ≤ Rp 99.999.999.999

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'backspace' | 'clear';

export function applyKey(digits: string, key: KeypadKey): string {
  if (key === 'clear') return '';
  if (key === 'backspace') return digits.slice(0, -1);

  const next = (digits + key).replace(/^0+/, '');
  return next.length > MAX_DIGITS ? digits : next;
}

export function digitsToAmount(digits: string): number {
  return digits === '' ? 0 : Number(digits);
}
