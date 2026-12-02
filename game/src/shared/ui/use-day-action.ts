import { useRef, useState } from 'react';
import type { DayActionResult } from '../../application/ports/day-actions';

/** Keep rapid clicks local; the parent owns the committed game snapshot. */
export function useDayAction(busy: boolean) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<DayActionResult>) {
    if (busy || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (!result.ok) setError(result.message);
    } catch {
      setError('Không thể hoàn tất thao tác. Vui lòng thử lại.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { pending: busy || pending, error, run };
}
