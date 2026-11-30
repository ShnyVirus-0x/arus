import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey } from '@/lib/date';

/**
 * Tanggal "hari ini" yang ikut berganti saat lewat tengah malam atau saat aplikasi
 * dibuka lagi dari background. Inilah yang membuat periode gajian dan "sisa hari"
 * otomatis diperbarui tanpa perlu menutup aplikasi.
 */
export function useToday(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () =>
      setNow((prev) => {
        const next = new Date();
        return dayKey(prev) === dayKey(next) ? prev : next;
      });

    const msToMidnight = () => {
      const n = new Date();
      return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1).getTime() - n.getTime();
    };

    let timer = setTimeout(function tick() {
      refresh();
      timer = setTimeout(tick, msToMidnight());
    }, msToMidnight());

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });

    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);

  return now;
}
