import type { Bill } from '@/domain/types';
import { addDays, daysInMonth, diffCalendarDays, startOfDay } from '@/lib/date';

/** "2026-12" */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Tanggal jatuh tempo pada bulan tertentu; tgl 29–31 di bulan pendek → hari terakhir. */
export function dueDateIn(year: number, monthIndex: number, dueDay: number): Date {
  return new Date(year, monthIndex, Math.min(dueDay, daysInMonth(year, monthIndex)));
}

export type BillStatus = 'paid' | 'overdue' | 'due-today' | 'soon' | 'upcoming';

export interface BillState {
  bill: Bill;
  status: BillStatus;
  /** Jatuh tempo yang relevan: bulan ini bila belum dibayar, bulan depan bila sudah. */
  dueDate: Date;
  /** Negatif = terlambat. */
  daysUntil: number;
}

export const SOON_DAYS = 3;

export function billState(bill: Bill, now: Date): BillState {
  const today = startOfDay(now);
  const thisMonthDue = dueDateIn(today.getFullYear(), today.getMonth(), bill.dueDay);
  const paidThisMonth = bill.lastPaidMonth === monthKey(today);

  if (paidThisMonth) {
    const next = dueDateIn(today.getFullYear(), today.getMonth() + 1, bill.dueDay);
    return { bill, status: 'paid', dueDate: next, daysUntil: diffCalendarDays(today, next) };
  }

  const daysUntil = diffCalendarDays(today, thisMonthDue);
  const status: BillStatus = daysUntil < 0 ? 'overdue' : daysUntil === 0 ? 'due-today' : daysUntil <= SOON_DAYS ? 'soon' : 'upcoming';
  return { bill, status, dueDate: thisMonthDue, daysUntil };
}

const STATUS_ORDER: Record<BillStatus, number> = { overdue: 0, 'due-today': 1, soon: 2, upcoming: 3, paid: 4 };

/** Tagihan aktif, yang paling mendesak di atas. */
export function sortedBillStates(bills: Bill[], now: Date): BillState[] {
  return bills
    .filter((b) => b.isActive)
    .map((b) => billState(b, now))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.dueDate.getTime() - b.dueDate.getTime());
}

export function unpaidTotal(states: BillState[]): number {
  return states.filter((s) => s.status !== 'paid').reduce((sum, s) => sum + s.bill.amount, 0);
}

export function describeDue(state: BillState): string {
  switch (state.status) {
    case 'paid':
      return 'Lunas bulan ini';
    case 'overdue':
      return `Terlambat ${-state.daysUntil} hari`;
    case 'due-today':
      return 'Jatuh tempo hari ini';
    default:
      return `${state.daysUntil} hari lagi`;
  }
}

export interface Reminder {
  id: string;
  date: Date;
  title: string;
  body: string;
}

export const REMINDER_HOUR = 9;

/**
 * Jadwal notifikasi lokal untuk 2 bulan ke depan: H-3 dan hari-H jam 09.00.
 * Hanya tanggal di masa depan, dan bulan yang sudah lunas dilewati.
 */
export function billReminders(bills: Bill[], now: Date, formatAmount: (n: number) => string): Reminder[] {
  const result: Reminder[] = [];
  for (const bill of bills) {
    if (!bill.isActive) continue;
    for (let offset = 0; offset < 2; offset++) {
      const due = dueDateIn(now.getFullYear(), now.getMonth() + offset, bill.dueDay);
      if (bill.lastPaidMonth === monthKey(due)) continue;
      const candidates: { kind: string; date: Date; body: string }[] = [
        { kind: 'h3', date: addDays(due, -SOON_DAYS), body: `Jatuh tempo ${SOON_DAYS} hari lagi · ${formatAmount(bill.amount)}` },
        { kind: 'h0', date: due, body: `Jatuh tempo hari ini · ${formatAmount(bill.amount)}` },
      ];
      for (const c of candidates) {
        const at = new Date(c.date.getFullYear(), c.date.getMonth(), c.date.getDate(), REMINDER_HOUR);
        if (at.getTime() <= now.getTime()) continue;
        result.push({ id: `bill:${bill.id}:${monthKey(due)}:${c.kind}`, date: at, title: bill.name, body: c.body });
      }
    }
  }
  return result;
}
