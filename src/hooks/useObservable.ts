import { useEffect, useState, type DependencyList } from 'react';
import type { Observable } from 'rxjs';

/**
 * Berlangganan ke Observable (query database "live") dan me-render ulang saat data berubah.
 * Langganan otomatis dilepas saat komponen unmount atau dependensi berubah,
 * sehingga tidak ada kebocoran memori.
 */
export function useObservable<T>(factory: () => Observable<T>, deps: DependencyList, initial: T): T {
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    const subscription = factory().subscribe({
      next: setValue,
      error: (error) => console.error('[useObservable]', error),
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}
