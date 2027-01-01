import { useState, useEffect } from './kit.js';
import { appDay } from '../core/dates.js';

// The current day, kept right past midnight, clock changes and time in the background.
export function useDay() {
  const [d, set] = useState(appDay());
  useEvery(() => set(appDay()));
  return d;
}
export function useNow() {
  const [n, set] = useState(() => new Date());
  useEvery(() => set(new Date()));
  return n;
}
function useEvery(f) {
  useEffect(() => {
    const t = setInterval(f, 15000);
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, []);
}
