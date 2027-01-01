import { useState, useEffect } from './kit.js';
import { lifeDay, prayer } from '../core/prayer.js';

// The current day, kept right past midnight, Fajr, clock changes and time in the background.
export function useDay() {
  const [d, set] = useState(lifeDay());
  useEvery(() => set(lifeDay()));
  useEffect(() => prayer.subscribe(() => set(lifeDay())), []);
  return d;
}
export function useNow(every) {
  const [n, set] = useState(() => new Date());
  useEvery(() => set(new Date()), every);
  return n;
}
function useEvery(f, every = 15000) {
  useEffect(() => {
    const t = setInterval(f, every);
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [every]);
}
