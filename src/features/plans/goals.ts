import type { Goal } from '@/domain/types';

export interface GoalProgress {
  goal: Goal;
  ratio: number;
  remaining: number;
  /** Sisa bulan termasuk bulan ini; null bila tanpa tenggat. */
  monthsLeft: number | null;
  /** Setoran per bulan agar tercapai tepat waktu (dibulatkan ke atas ke ribuan). */
  perMonth: number | null;
  done: boolean;
}

export function goalProgress(goal: Goal, now: Date): GoalProgress {
  const remaining = Math.max(0, goal.target - goal.saved);
  const ratio = goal.target > 0 ? Math.min(1, goal.saved / goal.target) : 0;
  const done = remaining === 0;

  if (goal.deadline === null) {
    return { goal, ratio, remaining, monthsLeft: null, perMonth: null, done };
  }
  const d = new Date(goal.deadline);
  const monthsLeft = Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth()) + 1);
  const perMonth = done ? 0 : Math.ceil(remaining / monthsLeft / 1000) * 1000;
  return { goal, ratio, remaining, monthsLeft, perMonth, done };
}
