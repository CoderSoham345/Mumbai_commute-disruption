/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Share2, Copy, Check, MessageSquare } from 'lucide-react';
import { AnalysisResult, TimeShiftOption } from '../types/commute';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';
import {
  formatStatusPing,
  getSmsSegmentInfo,
  type PingFormat,
  type PingLanguage,
  type PingTone,
} from '../utils/statusPing';

interface StatusPingViewProps {
  analysisResult: AnalysisResult;
  origin: string;
  destination: string;
  travelTime: string;
  selectedTimeShift: TimeShiftOption | null;
}

function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <span className="block text-xs font-bold text-slate-700 mb-2">{label}:</span>
      <div className="grid grid-flow-col auto-cols-fr gap-2 bg-slate-100 p-1 rounded-2xl text-xs font-bold">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={`py-2 rounded-xl transition-all ${value === id ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export const StatusPingView: React.FC<StatusPingViewProps> = ({
  analysisResult,
  origin,
  destination,
  travelTime,
  selectedTimeShift,
}) => {
  const [tone, setTone] = useState<PingTone>('casual');
  const [format, setFormat] = useState<PingFormat>('whatsapp');
  const [language, setLanguage] = useState<PingLanguage>('en');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [customMsg, setCustomMsg] = useState('');

  const defaultMsg = formatStatusPing(
    {
      origin,
      destination,
      travelTime,
      verdict: analysisResult.verdict,
      delay: analysisResult.estimatedDelay,
      action: analysisResult.alternativeAction,
      departure: selectedTimeShift?.departureTime,
      advisories: (analysisResult.matchedAlerts ?? []).map((a) => a.summary).filter(Boolean),
    },
    format,
    tone,
    language,
  );

  const activeMsg = customMsg || defaultMsg;
  const smsInfo = format === 'sms' ? getSmsSegmentInfo(activeMsg, language) : null;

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

        {/* Format, Tone, and Language Selectors */}
        <Segmented
          label="Format"
          options={[['whatsapp', 'WhatsApp'], ['slack', 'Slack'], ['sms', 'Compact SMS']]}
          value={format}
          onChange={(value) => { setFormat(value); setCustomMsg(''); }}
        />
        <Segmented
          label="Tone"
          options={[['casual', 'Casual / Friends'], ['formal', 'Formal / Work'], ['hinglish', 'Hinglish']]}
          value={tone}
          onChange={(value) => { setTone(value); setCustomMsg(''); }}
        />
        {tone !== 'hinglish' && (
          <Segmented
            label="Language"
            options={[['en', 'English'], ['mr', 'मराठी'], ['hi', 'हिन्दी']]}
            value={language}
            onChange={(value) => { setLanguage(value); setCustomMsg(''); }}
          />
        )}

        {/* Editable Message Box */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="status-ping-preview" className="block text-xs font-bold text-slate-700">
              Editable Message Preview:
            </label>
            {smsInfo && (
              <span
                role="status"
                className={`text-[11px] font-semibold ${smsInfo.exceedsSingleSegment ? 'text-amber-700' : 'text-slate-500'}`}
              >
                {smsInfo.length} / {smsInfo.limit} chars ({smsInfo.encoding === 'UCS-2' ? 'Unicode SMS' : 'GSM SMS'})
                {smsInfo.exceedsSingleSegment ? ' — exceeds 1 SMS segment' : ''}
              </span>
            )}
          </div>
          <textarea
            id="status-ping-preview"
            lang={language}
            rows={7}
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
        <p role="status" aria-live="polite" className="text-xs font-bold text-emerald-700 text-center">
          {copied ? 'Copied!' : ''}
        </p>
        {copyError && <p role="alert" className="text-xs font-medium text-rose-600 text-center">{copyError}</p>}

      </div>
    </div>
  );
};
