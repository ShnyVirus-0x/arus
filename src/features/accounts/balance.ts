import type { Account, Rupiah, Transaction } from '@/domain/types';

type TxForBalance = Pick<Transaction, 'type' | 'amount' | 'accountId' | 'toAccountId'>;

/**
 * Saldo = saldo awal + pemasukan − pengeluaran ± transfer.
 * Dihitung dari transaksi (sumber kebenaran tunggal), tidak disimpan terpisah,
 * sehingga saldo tidak pernah "melenceng" dari riwayat transaksinya.
 * Untuk skala pribadi (ribuan transaksi/tahun) ini cepat; bila kelak lambat,
 * cukup tambahkan cache saldo per akun tanpa mengubah pemanggil fungsi ini.
 */
export function computeBalances(accounts: Account[], transactions: TxForBalance[]): Map<string, Rupiah> {
  const balances = new Map<string, Rupiah>(accounts.map((a) => [a.id, a.initialBalance]));
  const add = (id: string | null, delta: number) => {
    if (id && balances.has(id)) balances.set(id, (balances.get(id) ?? 0) + delta);
  };

  for (const tx of transactions) {
    switch (tx.type) {
      case 'income':
        add(tx.accountId, tx.amount);
        break;
      case 'expense':
        add(tx.accountId, -tx.amount);
        break;
      case 'transfer':
        add(tx.accountId, -tx.amount);
        add(tx.toAccountId, tx.amount);
        break;
    }
  }
  return balances;
}

export function totalBalance(balances: Map<string, Rupiah>): Rupiah {
  let sum = 0;
  for (const v of balances.values()) sum += v;
  return sum;
}

export interface Cashflow {
  income: Rupiah;
  expense: Rupiah;
  net: Rupiah;
}

/** Transfer antar akun sendiri bukan pemasukan/pengeluaran, jadi diabaikan. */
export function computeCashflow(transactions: Pick<Transaction, 'type' | 'amount'>[]): Cashflow {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expense += tx.amount;
  }
  return { income, expense, net: income - expense };
}

export function spentByCategory(transactions: Pick<Transaction, 'type' | 'amount' | 'categoryId'>[]): Map<string, Rupiah> {
  const result = new Map<string, Rupiah>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.categoryId) continue;
    result.set(tx.categoryId, (result.get(tx.categoryId) ?? 0) + tx.amount);
  }
  return result;
}
