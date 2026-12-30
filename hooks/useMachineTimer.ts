import { useEffect, useState } from 'react';
import { useTimer } from './useTimer';

/**
 * Hook to calculate elapsed time for a running machine
 */
export const useMachineTimer = (
  startTimestamp: number | undefined,
  status: string | undefined,
  workMinutes: number = 0
) => {
  const now = useTimer(); // Updates every second
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [elapsedFormatted, setElapsedFormatted] = useState('00:00');
  useEffect(() => {
    // Calculate accumulated seconds from stored workMinutes
    const accumulatedSeconds = Math.round((workMinutes || 0) * 60);

    // If running, add live elapsed. If the start timestamp is missing or invalid,
    // count from now so the timer still runs visually.
    const effectiveStartTimestamp = status === 'running' && startTimestamp && startTimestamp > 0
      ? startTimestamp
      : status === 'running'
      ? now
      : 0;

    let totalSeconds = accumulatedSeconds;
    if (status === 'running') {
      totalSeconds += Math.floor((now - effectiveStartTimestamp) / 1000);
      if (!startTimestamp || startTimestamp <= 0) {
        console.warn('useMachineTimer: running status without valid startTimestamp', {
          status,
          startTimestamp,
          workMinutes,
          effectiveStartTimestamp
        });
      }
    }

    setElapsedSeconds(totalSeconds);

    // Format as HH:MM:SS or MM:SS depending on duration
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      setElapsedFormatted(
        `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
      );
    } else {
      setElapsedFormatted(
        `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
      );
    }
  }, [now, startTimestamp, status, workMinutes]);

  return {
    elapsedSeconds,
    elapsedFormatted,
    isRunning: status === 'running'
  };
};

/**
 * Format seconds to HH:MM:SS or MM:SS
 */
export const formatElapsedTime = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  } else {
    return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
};
