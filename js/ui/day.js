import { useState, useEffect } from './kit.js';
import { lifeDay, prayer } from '../core/prayer.js';

// The current day, kept right past midnight, Fajr, clock changes and time in the background.
export function useDay() {
  const [d, set] = useState(lifeDay());
  useEvery(() => set(lifeDay()));
  useEffect(() => prayer.subscribe(() => set(lifeDay())), []);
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
