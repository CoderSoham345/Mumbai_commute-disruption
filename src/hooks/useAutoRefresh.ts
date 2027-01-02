import { useCallback, useEffect, useRef, useState } from 'react';

export type AutoRefreshInterval = 0 | 2 | 5 | 10;

export const AUTO_REFRESH_OPTIONS: readonly AutoRefreshInterval[] = [0, 2, 5, 10];

export interface AutoRefreshSnapshot {
  remainingSeconds: number;
  isPaused: boolean;
}

export interface AutoRefreshControllerOptions {
  intervalMinutes: AutoRefreshInterval;
  onRefresh: () => void;
  onStateChange: (snapshot: AutoRefreshSnapshot) => void;
  getVisibilityState?: () => DocumentVisibilityState;
  visibilityTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  setIntervalFn?: (handler: () => void, timeout: number) => ReturnType<typeof setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof setInterval>) => void;
}

export interface AutoRefreshController {
  start: () => void;
  reset: () => void;
  dispose: () => void;
}

/** Formats remaining seconds as MM:SS for the auto-refresh countdown indicator. */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Manages a 1-second countdown timer that pauses when the document is hidden
 * and cleans up all timers and listeners on dispose.
 */
export function createAutoRefreshController({
  intervalMinutes,
  onRefresh,
  onStateChange,
  getVisibilityState = () => (typeof document !== 'undefined' ? document.visibilityState : 'visible'),
  visibilityTarget = typeof document !== 'undefined' ? document : null,
  setIntervalFn = globalThis.setInterval.bind(globalThis),
  clearIntervalFn = globalThis.clearInterval.bind(globalThis),
}: AutoRefreshControllerOptions): AutoRefreshController {
  const totalSeconds = intervalMinutes > 0 ? intervalMinutes * 60 : 0;
  let remainingSeconds = totalSeconds;
  let isPaused = intervalMinutes > 0 && getVisibilityState() === 'hidden';
  let timerId: ReturnType<typeof setInterval> | null = null;
  let disposed = false;

  const emit = () => {
    if (!disposed) {
      onStateChange({ remainingSeconds, isPaused });
    }
  };

  const stopTimer = () => {
    if (timerId !== null) {
      clearIntervalFn(timerId);
      timerId = null;
    }
  };

  const startTimer = () => {
    if (disposed || intervalMinutes <= 0 || isPaused || timerId !== null) {
      return;
    }
    timerId = setIntervalFn(() => {
      if (disposed || isPaused) return;
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = totalSeconds;
        emit();
        onRefresh();
        return;
      }
      emit();
    }, 1000);
  };

  const handleVisibilityChange = () => {
    if (disposed || intervalMinutes <= 0) return;
    const hidden = getVisibilityState() === 'hidden';
    if (hidden === isPaused) return;
    isPaused = hidden;
    if (isPaused) {
      stopTimer();
    } else {
      startTimer();
    }
    emit();
  };

  return {
    start() {
      emit();
      if (intervalMinutes <= 0) return;
      visibilityTarget?.addEventListener('visibilitychange', handleVisibilityChange);
      if (!isPaused) {
        startTimer();
      }
    },
    reset() {
      if (disposed || intervalMinutes <= 0) return;
      remainingSeconds = totalSeconds;
      emit();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTimer();
      visibilityTarget?.removeEventListener('visibilitychange', handleVisibilityChange);
    },
  };
}

export interface UseAutoRefreshOptions {
  onRefresh: () => void;
  initialInterval?: AutoRefreshInterval;
}

export interface UseAutoRefreshResult {
  intervalMinutes: AutoRefreshInterval;
  setIntervalMinutes: (minutes: AutoRefreshInterval) => void;
  remainingSeconds: number;
  isPaused: boolean;
  resetCountdown: () => void;
}

export function useAutoRefresh({
  onRefresh,
  initialInterval = 0,
}: UseAutoRefreshOptions): UseAutoRefreshResult {
  const [intervalMinutes, setIntervalMinutes] = useState<AutoRefreshInterval>(initialInterval);
  const [snapshot, setSnapshot] = useState<AutoRefreshSnapshot>(() => ({
    remainingSeconds: initialInterval > 0 ? initialInterval * 60 : 0,
    isPaused: false,
  }));

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const controllerRef = useRef<AutoRefreshController | null>(null);

  useEffect(() => {
    const controller = createAutoRefreshController({
      intervalMinutes,
      onRefresh: () => onRefreshRef.current(),
      onStateChange: setSnapshot,
    });
    controllerRef.current = controller;
    controller.start();

    return () => {
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [intervalMinutes]);

  const resetCountdown = useCallback(() => {
    controllerRef.current?.reset();
  }, []);

  return {
    intervalMinutes,
    setIntervalMinutes,
    remainingSeconds: snapshot.remainingSeconds,
    isPaused: snapshot.isPaused,
    resetCountdown,
  };
}
