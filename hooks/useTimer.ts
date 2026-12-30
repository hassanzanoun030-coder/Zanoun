import { useState, useEffect } from 'react';

let globalNow = Date.now();
const listeners = new Set<(now: number) => void>();

setInterval(() => {
  globalNow = Date.now();
  listeners.forEach(l => l(globalNow));
}, 1000);

export const useTimer = () => {
  const [now, setNow] = useState(globalNow);

  useEffect(() => {
    const listener = (time: number) => setNow(time);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return now;
};
