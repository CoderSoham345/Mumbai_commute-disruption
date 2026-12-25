/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Share2, Copy, Check, MessageSquare } from 'lucide-react';
import { AnalysisResult, TimeShiftOption } from '../types/commute';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';

interface StatusPingViewProps {
  analysisResult: AnalysisResult;
  origin: string;
  destination: string;
  travelTime: string;
  selectedTimeShift: TimeShiftOption | null;
}

export const StatusPingView: React.FC<StatusPingViewProps> = ({
  analysisResult,
  origin,
  destination,
  travelTime,
  selectedTimeShift,
}) => {
  const [tone, setTone] = useState<'casual' | 'formal' | 'slack'>('casual');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [customMsg, setCustomMsg] = useState('');

  const defaultMsg = tone === 'slack' 
    ? `:train: *Commute Update (${origin} → ${destination})*: Status is *${analysisResult.verdict}* (${analysisResult.estimatedDelay}). Recommended: ${analysisResult.alternativeAction}${selectedTimeShift ? ` [Dep: ${selectedTimeShift.departureTime}]` : ''}`
    : tone === 'formal'
    ? `Commute advisory notice for ${origin} to ${destination} at ${travelTime}. Impact level: ${analysisResult.verdict} (${analysisResult.estimatedDelay} estimated delay). Action: ${analysisResult.alternativeAction}`
    : `Hey! Commute from ${origin} to ${destination} at ${travelTime} has a ${analysisResult.verdict} (${analysisResult.estimatedDelay}). Taking recommended reroute!`;

  const activeMsg = customMsg || defaultMsg;

  const handleCopy = async () => {
    setCopyError('');
    const result = await copyTextToClipboard(activeMsg);
    if (result.ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
      setCopyError(COPY_ERROR_MESSAGE);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="bg-white/95 backdrop-blur-md rounded-3xl p-8 border border-slate-200/80 shadow-2xl space-y-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-sky-500 to-indigo-600" />

        <div className="flex items-center space-x-3">
          <div className="p-3 rounded-2xl bg-sky-50 text-sky-600">
            <Share2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Status Ping Studio</h2>
            <p className="text-xs text-slate-500">Generate and copy ready-to-send WhatsApp, Discord, Slack, or college updates</p>
          </div>
        </div>

        {/* Tone Selector */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">Select Ping Tone & Format:</label>
          <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-2xl text-xs font-bold">
            <button
              onClick={() => { setTone('casual'); setCustomMsg(''); }}
              className={`py-2 rounded-xl transition-all ${tone === 'casual' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'}`}
            >
              Casual / Friends
            </button>
            <button
              onClick={() => { setTone('formal'); setCustomMsg(''); }}
              className={`py-2 rounded-xl transition-all ${tone === 'formal' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'}`}
            >
              Formal / Work
            </button>
            <button
              onClick={() => { setTone('slack'); setCustomMsg(''); }}
              className={`py-2 rounded-xl transition-all ${tone === 'slack' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'}`}
            >
              Slack / Discord
            </button>
          </div>
        </div>

        {/* Editable Message Box */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">Editable Message Preview:</label>
          <textarea
            rows={4}
            value={activeMsg}
            onChange={(e) => setCustomMsg(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/30 leading-relaxed shadow-inner"
          />
        </div>

        {/* Copy Button */}
        <button
          onClick={handleCopy}
          className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-sky-500/25 transition-all flex items-center justify-center space-x-2"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-200" />
              <span>Copied to Clipboard!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>Copy Status Ping</span>
            </>
          )}
        </button>
        {copyError && <p role="alert" className="text-xs font-medium text-rose-600 text-center">{copyError}</p>}

      </div>
    </div>
  );
};
