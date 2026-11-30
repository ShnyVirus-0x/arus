import { applyKey, digitsToAmount, MAX_DIGITS, type KeypadKey } from './amountInput';

const press = (keys: KeypadKey[]) => keys.reduce(applyKey, '');

describe('applyKey', () => {
  it('menyusun angka dan tombol 000', () => {
    expect(press(['2', '8', '000'])).toBe('28000');
  });
  it('tidak membuat nol di depan', () => {
    expect(press(['0', '0', '5'])).toBe('5');
    expect(press(['000'])).toBe('');
  });
  it('backspace dan clear', () => {
    expect(press(['1', '2', 'backspace'])).toBe('1');
    expect(press(['1', '2', 'clear'])).toBe('');
    expect(press(['backspace'])).toBe('');
  });
  it('menolak melebihi batas digit tanpa memotong input lama', () => {
    const full = '9'.repeat(MAX_DIGITS);
    expect(applyKey(full, '9')).toBe(full);
    expect(applyKey('9'.repeat(MAX_DIGITS - 1), '000')).toBe('9'.repeat(MAX_DIGITS - 1));
  });
});

describe('digitsToAmount', () => {
  it('string kosong = 0', () => {
    expect(digitsToAmount('')).toBe(0);
    expect(digitsToAmount('28000')).toBe(28000);
  });
});
