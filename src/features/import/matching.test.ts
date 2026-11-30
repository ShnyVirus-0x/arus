import type { Transaction } from '@/domain/types';
import { findMatch } from './matching';

const tx = (p: Partial<Transaction>): Transaction => ({
  id: 't1', type: 'expense', amount: 74_300, accountId: 'm', toAccountId: null, categoryId: 'c', note: '',
  occurredAt: new Date(2026, 11, 11, 19).getTime(), source: 'manual', externalRef: null, receiptFile: null, ...p,
});

describe('findMatch', () => {
  it('exact berdasarkan externalRef', () => {
    const r = findMatch({ externalRef: 'mut:a#1', amount: 1, type: 'expense', occurredAt: 0 }, [tx({ externalRef: 'mut:a#1' })]);
    expect(r.kind).toBe('exact');
  });
  it('likely: nominal & jenis sama dalam ±1 hari', () => {
    const at = new Date(2026, 11, 12, 12).getTime();
    expect(findMatch({ externalRef: 'x', amount: 74_300, type: 'expense', occurredAt: at }, [tx({})]).kind).toBe('likely');
    expect(findMatch({ externalRef: 'x', amount: 74_300, type: 'income', occurredAt: at }, [tx({})]).kind).toBe('none');
    const far = new Date(2026, 11, 14).getTime();
    expect(findMatch({ externalRef: 'x', amount: 74_300, type: 'expense', occurredAt: far }, [tx({})]).kind).toBe('none');
  });
  it('transaksi yang sudah dipasangkan tidak dipakai dua kali', () => {
    const at = new Date(2026, 11, 11).getTime();
    expect(findMatch({ externalRef: null, amount: 74_300, type: 'expense', occurredAt: at }, [tx({})], new Set(['t1'])).kind).toBe('none');
  });
});
