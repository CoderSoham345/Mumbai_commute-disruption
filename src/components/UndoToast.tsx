/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Undo2, X } from 'lucide-react';

interface UndoToastProps {
  visible: boolean;
  message?: string;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({
  visible,
  message = 'Workbench cleared.',
  onUndo,
  onDismiss,
}) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="workbench-undo-toast"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 pointer-events-none flex justify-center sm:justify-end"
    >
      <div className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border border-slate-700 bg-[#111827]/95 shadow-2xl backdrop-blur-xl text-xs font-semibold text-slate-200 max-w-sm w-full sm:w-auto">
        <span className="flex-1">{message}</span>
        <button
          type="button"
          data-testid="workbench-undo"
          onClick={onUndo}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-indigo-300 hover:text-indigo-200 hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss undo notification"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
