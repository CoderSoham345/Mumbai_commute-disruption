/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Megaphone, X } from 'lucide-react';
import { CORRIDOR_STATIONS } from '../data/stations';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';
import {
  buildDisruptionDraft,
  DRAFT_CHAR_LIMIT,
  ISSUE_TYPES,
  type DisruptionIssueType,
} from '../utils/disruptionDraft';

export interface DisruptionDraftPanelProps {
  open: boolean;
  onClose: () => void;
}

const CORRIDORS = Object.keys(CORRIDOR_STATIONS);
const DEFAULT_CORRIDOR = CORRIDORS[0] ?? 'Central Line';

/**
 * Drawer that turns a disruption a commuter just noticed into a ready-to-paste
 * status line, kept under the 280-character post limit with a one-click copy.
 */
export const DisruptionDraftPanel: React.FC<DisruptionDraftPanelProps> = ({ open, onClose }) => {
  const [corridor, setCorridor] = useState(DEFAULT_CORRIDOR);
  const [station, setStation] = useState(CORRIDOR_STATIONS[DEFAULT_CORRIDOR]?.[0] ?? 'CSMT');
  const [issueType, setIssueType] = useState<DisruptionIssueType>('Delayed');
  const [minutes, setMinutes] = useState(15);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);

  const stations = CORRIDOR_STATIONS[corridor] ?? [];
  const draft = useMemo(
    () => buildDisruptionDraft({ corridor, station, issueType, minutes }),
    [corridor, station, issueType, minutes],
  );

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setCopyError('');
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCorridorChange = (nextCorridor: string) => {
    setCorridor(nextCorridor);
    setStation(CORRIDOR_STATIONS[nextCorridor]?.[0] ?? '');
  };

  const handleCopy = async () => {
    setCopyError('');
    const result = await copyTextToClipboard(draft.text);
    if (result.ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
      setCopyError(COPY_ERROR_MESSAGE);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-slate-900/60 backdrop-blur-sm print:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="disruption-draft-title"
        className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-2xl space-y-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-pink-500 text-white flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </span>
            <div>
              <h2 id="disruption-draft-title" className="text-sm font-black text-slate-900">
                Draft a live update
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">
                Pick what you are seeing and copy the post.
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close draft panel"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="draft-corridor" className="block text-xs font-bold text-slate-700 mb-1">
              Corridor
            </label>
            <select
              id="draft-corridor"
              value={corridor}
              onChange={(event) => handleCorridorChange(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-800"
            >
              {CORRIDORS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="draft-station" className="block text-xs font-bold text-slate-700 mb-1">
              Station
            </label>
            <select
              id="draft-station"
              value={station}
              onChange={(event) => setStation(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-800"
            >
              {stations.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div role="group" aria-label="Issue type">
          <span className="block text-xs font-bold text-slate-700 mb-1">Issue</span>
          <div className="grid grid-flow-col auto-cols-fr gap-1.5 bg-slate-100 p-1 rounded-2xl text-[11px] font-bold">
            {ISSUE_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={issueType === type}
                onClick={() => setIssueType(type)}
                className={`py-2 rounded-xl transition-all ${
                  issueType === type ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="draft-minutes" className="block text-xs font-bold text-slate-700 mb-1">
            Minutes delayed
          </label>
          <input
            id="draft-minutes"
            type="number"
            min={0}
            max={999}
            value={minutes}
            disabled={issueType === 'Cancelled'}
            onChange={(event) => setMinutes(Number(event.target.value))}
            className="w-28 rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50"
          />
          {issueType === 'Cancelled' && (
            <p className="mt-1 text-[11px] text-slate-500">Cancellations do not use a delay length.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <p className="text-[11px] font-bold text-slate-500">Preview</p>
          <p data-testid="draft-preview" className="text-xs font-semibold leading-relaxed text-slate-800 whitespace-pre-wrap">
            {draft.text}
          </p>
          <p className="text-[11px] font-mono text-slate-500">
            {draft.length}/{DRAFT_CHAR_LIMIT} characters
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs shadow-lg shadow-indigo-500/20 transition-all flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy post'}</span>
          </button>
          <p aria-live="polite" role="status" className="text-[11px] font-semibold text-emerald-700">
            {copyError ? '' : copied ? 'Draft copied to the clipboard.' : ''}
          </p>
        </div>
        {copyError && <p className="text-[11px] font-semibold text-rose-600">{copyError}</p>}
      </div>
    </div>
  );
};
