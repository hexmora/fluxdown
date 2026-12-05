import { clamp, isEnableRAF } from '@fluxdown/utils';
import { useEffect, useState } from 'react';

const APPEAR_INTERVAL_MS = 33;

const APPEAR_STEPS = 24;

export interface AppearState {
  progress: number;

  complete: boolean;
}

const getProgress = (now: number, start: number, duration: number): number => {
  if (duration <= 0) {
    return 1;
  }

  return clamp((now - start) / duration, 0, 1);
};

const quantizeProgress = (value: number): number => {
  if (value >= 1) {
    return 1;
  }

  return Math.round(value * APPEAR_STEPS) / APPEAR_STEPS;
};

export const easeOutCubic = (progress: number): number => {
  const t = clamp(progress, 0, 1);

  return 1 - (1 - t) ** 3;
};

export const useAppear = (start: number, duration: number): AppearState => {
  const [progress, setProgress] = useState(() =>
    quantizeProgress(getProgress(performance.now(), start, duration)),
  );

  useEffect(() => {
    const initial = getProgress(performance.now(), start, duration);

    setProgress(quantizeProgress(initial));

    if (initial >= 1) {
      return undefined;
    }

    if (isEnableRAF()) {
      let frame = 0;

      const tick = () => {
        const next = getProgress(performance.now(), start, duration);

        setProgress(quantizeProgress(next));

        if (next < 1) {
          frame = requestAnimationFrame(tick);
        }
      };

      frame = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(frame);
      };
    }

    const timer = setInterval(() => {
      const next = getProgress(performance.now(), start, duration);

      setProgress(quantizeProgress(next));

      if (next >= 1) {
        clearInterval(timer);
      }
    }, APPEAR_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [start, duration]);

  return { progress, complete: progress >= 1 };
};
