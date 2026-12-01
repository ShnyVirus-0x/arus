import { useSyncExternalStore } from 'react';

import { DEFAULT_SETTINGS, type Settings } from '@/domain/types';
import { assertValidPayday } from '@/features/budget/period';

import { kvGet, kvSet } from './repositories';

const KEY = 'settings';

let current: Settings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Gabungkan dengan default & buang nilai tak valid (mis. dari file cadangan lama). */
function sanitize(input: Partial<Settings> | undefined): Settings {
  const merged = { ...DEFAULT_SETTINGS, ...input };
  const isDay = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 31;
  const payday = isDay(merged.payday) ? merged.payday : DEFAULT_SETTINGS.payday;
  return {
    payday,
    // Data lama belum punya salaryDay: dulu tanggal gajian = awal periode, jadi pakai itu.
    salaryDay: isDay(input?.salaryDay) ? input.salaryDay : payday,
    weekendRule: merged.weekendRule === 'previous-workday' ? 'previous-workday' : 'none',
    displayName: typeof merged.displayName === 'string' ? merged.displayName.slice(0, 40) : '',
    lockEnabled: merged.lockEnabled === true,
    billReminders: merged.billReminders === true,
  };
}

/** Dipanggil saat startup, sebelum layar dirender. */
export async function loadSettings(): Promise<void> {
  current = sanitize(await kvGet<Partial<Settings>>(KEY));
  emit();
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...current, ...patch };
  assertValidPayday(next.payday);
  assertValidPayday(next.salaryDay);
  await kvSet(KEY, next);
  current = next;
  emit();
}

export async function replaceSettings(settings: Partial<Settings>): Promise<void> {
  const next = sanitize(settings);
  await kvSet(KEY, next);
  current = next;
  emit();
}

export function getSettings(): Settings {
  return current;
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
