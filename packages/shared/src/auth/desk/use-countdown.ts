import { useEffect, useState } from 'react';

/** Seconds left until `until` (epoch ms), ticking once a second. 0 when null or past. */
export function useCountdown(until: number | null): number {
  const left = () => (until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0);
  const [seconds, setSeconds] = useState(left);

  useEffect(() => {
    setSeconds(left());
    if (!until || until <= Date.now()) return;
    const id = setInterval(() => {
      const now = left();
      setSeconds(now);
      if (now === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);

  return seconds;
}

/** "0:24" under a minute and a half, "12 minutes" / "1 hour" above. */
export function formatWait(seconds: number): string {
  if (seconds < 90) return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const minutes = Math.ceil(seconds / 60);
  return minutes >= 55 ? '1 hour' : `${minutes} minutes`;
}
