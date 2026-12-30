/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { SUNDAY_MEGA_BLOCK_PACK } from '../data/mumbaiTransitData';
import type { CommuteModeFilter, WeatherMode } from '../types/commute';

export interface PlannerState {
  origin: string;
  destination: string;
  travelTime: string;
  bufferMinutes: number;
  modeFilter: CommuteModeFilter;
  weatherMode: WeatherMode;
  rawAdvisoriesText: string;
}

export const DEFAULT_PLANNER_STATE: PlannerState = {
  origin: 'Bhandup',
  destination: 'CSMT',
  travelTime: '12:30 PM',
  bufferMinutes: 30,
  modeFilter: 'All',
  weatherMode: 'normal',
  rawAdvisoriesText: SUNDAY_MEGA_BLOCK_PACK,
};

export const UNDO_TOAST_MS = 5000;

export interface WorkbenchResetControllerOptions {
  getState: () => PlannerState;
  applyState: (state: PlannerState) => void;
  toastMs?: number;
  setTimeoutImpl?: (fn: () => void, ms: number) => unknown;
  clearTimeoutImpl?: (handle: unknown) => void;
  onSnapshotChange?: (snapshot: PlannerState | null) => void;
}

export interface WorkbenchResetController {
  reset: () => void;
  undo: () => void;
  dismiss: () => void;
  snapshot: () => PlannerState | null;
}

export function createWorkbenchResetController(options: WorkbenchResetControllerOptions): WorkbenchResetController {
  const setTimer = options.setTimeoutImpl ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimeoutImpl ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const toastMs = options.toastMs ?? UNDO_TOAST_MS;
  let snapshot: PlannerState | null = null;
  let timer: unknown = null;

  const clearTimerNow = () => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  };

  const setSnapshot = (next: PlannerState | null) => {
    snapshot = next;
    options.onSnapshotChange?.(next);
  };

  const clearSnapshot = () => {
    clearTimerNow();
    setSnapshot(null);
  };

  return {
    reset() {
      // Store the current state first so Undo can restore it even when
      // the workbench is already at its defaults.
      setSnapshot({ ...options.getState() });
      options.applyState({ ...DEFAULT_PLANNER_STATE });
      clearTimerNow();
      timer = setTimer(() => {
        timer = null;
        clearSnapshot();
      }, toastMs);
    },
    undo() {
      if (!snapshot) return;
      const previous = snapshot;
      clearSnapshot();
      options.applyState({ ...previous });
    },
    dismiss() {
      clearSnapshot();
    },
    snapshot() {
      return snapshot;
    },
  };
}

export function useWorkbenchReset(
  getState: () => PlannerState,
  applyState: (state: PlannerState) => void,
) {
  const [undoSnapshot, setUndoSnapshot] = useState<PlannerState | null>(null);
  const controllerRef = useRef<WorkbenchResetController | null>(null);
  const getStateRef = useRef(getState);
  const applyStateRef = useRef(applyState);
  getStateRef.current = getState;
  applyStateRef.current = applyState;

  if (!controllerRef.current) {
    controllerRef.current = createWorkbenchResetController({
      getState: () => getStateRef.current(),
      applyState: (next) => applyStateRef.current(next),
      onSnapshotChange: (next) => setUndoSnapshot(next),
    });
  }

  const controller = controllerRef.current;

  const resetWorkbench = useCallback(() => controller.reset(), [controller]);
  const undoReset = useCallback(() => controller.undo(), [controller]);
  const dismissUndo = useCallback(() => controller.dismiss(), [controller]);

  useEffect(() => () => controller.dismiss(), [controller]);

  return {
    undoSnapshot,
    isUndoVisible: undoSnapshot !== null,
    resetWorkbench,
    undoReset,
    dismissUndo,
  };
}
