import { createElement } from 'react';

import { colors } from './theme';

interface Props {
  value: Date;
  onChange: (date: Date) => void;
  maximumDate?: Date;
  accessibilityLabel?: string;
}

/** "2026-12-12T12:40" dalam waktu lokal, format yang dipakai <input type="datetime-local">. */
const toLocalInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Web/PWA: pemilih tanggal & jam bawaan Safari. */
export function DateTimeField({ value, onChange, maximumDate, accessibilityLabel }: Props) {
  return createElement('input', {
    type: 'datetime-local',
    value: toLocalInput(value),
    max: maximumDate ? toLocalInput(maximumDate) : undefined,
    'aria-label': accessibilityLabel ?? 'Tanggal dan jam',
    onChange: (e: { target: { value: string } }) => {
      const d = new Date(e.target.value); // tanpa zona → ditafsirkan sebagai waktu lokal
      if (!Number.isNaN(d.getTime())) onChange(d);
    },
    style: {
      font: 'inherit',
      fontSize: 16, // < 16px membuat Safari iOS memperbesar layar saat fokus
      color: colors.text,
      background: colors.surfaceMuted,
      border: 'none',
      borderRadius: 10,
      padding: '8px 10px',
      minHeight: 40,
    },
  });
}
