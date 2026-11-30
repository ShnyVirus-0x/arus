import { useSyncExternalStore } from 'react';

import { database } from '@/db';
import { DEFAULT_SETTINGS, type Settings } from '@/domain/types';
import { assertValidPayday } from '@/features/budget/period';

const KEY = 'settings';

let current: Settings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Dipanggil sekali saat startup, sebelum layar dirender. */
export async function loadSettings(): Promise<void> {
  const stored = await database.localStorage.get<Partial<Settings>>(KEY);
  current = { ...DEFAULT_SETTINGS, ...stored };
  emit();
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...current, ...patch };
  assertValidPayday(next.payday);
  await database.localStorage.set(KEY, next);
  current = next;
  emit();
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
