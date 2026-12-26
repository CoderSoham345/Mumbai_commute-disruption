/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Copy, 
  Check, 
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  Sliders,
  Bell
} from 'lucide-react';
import { AnalysisResult, TimeShiftOption } from '../types/commute';
import { RouteStatusBadge, ServiceTypeBadge } from './BestRouteBadges';
import { formatWhatsAppSummary } from '../services/commuteAnalyzer';
import { createDepartureReminderIcs } from '../utils/icsExport';
import { getDepartureReminderTime, requestDepartureReminderPermission, showDepartureReminder } from '../utils/departureReminder';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';

import { buildRouteShareUrl } from '../hooks/useRouteQuerySync';

interface ShareCalendarExportProps {
  analysisResult: AnalysisResult;
  origin: string;
  destination: string;
  selectedTimeShift: TimeShiftOption | null;
  departureTime: string;
}

export const ShareCalendarExport: React.FC<ShareCalendarExportProps> = ({ analysisResult, origin, destination, selectedTimeShift, departureTime }) => {
  const [whatsAppCopied, setWhatsAppCopied] = useState(false);
  const [shareCopyError, setShareCopyError] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderScheduled, setReminderScheduled] = useState(false);
  const [reminderPending, setReminderPending] = useState(false);
  const reminderTimer = useRef<number | null>(null);
  const reminderRequest = useRef(0);
  const recommended = analysisResult.timeShifts.find(option => option.isBestWindow) ?? selectedTimeShift ?? analysisResult.timeShifts[0] ?? { label: 'Selected departure', departureTime };
  const disruptionReason = analysisResult.matchedAlerts[0]?.rawText ?? analysisResult.explanation;
  const shareInput = {
    origin,
    destination,
    departureTime: selectedTimeShift?.departureTime ?? departureTime,
    recommendedWindow: {
      label: recommended.label,
      departureTime: recommended.departureTime,
      ...('arrivalTime' in recommended && recommended.arrivalTime ? { arrivalTime: recommended.arrivalTime } : {}),
    },
    disruptionReason,
  };

  useEffect(() => {
    setReminderMessage('');
    setReminderScheduled(false);
    setReminderPending(false);
    return () => {
      reminderRequest.current += 1;
      if (reminderTimer.current !== null) window.clearTimeout(reminderTimer.current);
      reminderTimer.current = null;
    };
  }, [origin, destination, recommended.departureTime]);

  const toggleBrowserReminder = async () => {
    if (reminderTimer.current !== null) {
      window.clearTimeout(reminderTimer.current);
      reminderTimer.current = null;
      setReminderScheduled(false);
      setReminderMessage('Departure reminder cancelled.');
      return;
    }

    const request = ++reminderRequest.current;
    setReminderPending(true);
    setReminderMessage('');
    const notification = window.Notification;
    const permission = await requestDepartureReminderPermission(notification);
    if (request !== reminderRequest.current) return;
    setReminderPending(false);

    if (permission !== 'granted') {
      setReminderMessage(permission === 'unsupported' ? 'Browser notifications are not supported here. Use the .ics reminder instead.' :
        permission === 'denied' ? 'Notifications are blocked. Allow them in your browser site settings or use the .ics reminder.' :
        permission === 'default' ? 'Notification permission was not granted. You can try again or use the .ics reminder.' :
        'Could not request notification permission. Use the .ics reminder instead.');
      return;
    }

    const reminderTime = getDepartureReminderTime(recommended.departureTime, new Date());
    if (!reminderTime) {
      setReminderMessage('The recommended departure time is invalid. Choose another departure.');
      return;
    }
    reminderTimer.current = window.setTimeout(() => {
      reminderTimer.current = null;
      setReminderScheduled(false);
      setReminderMessage(showDepartureReminder(notification, origin, destination, recommended.departureTime) ?
        'Departure reminder sent.' : 'Could not display the reminder. Check browser notification settings or use the .ics reminder.');
    }, Math.max(0, reminderTime.getTime() - Date.now()));
    setReminderScheduled(true);
    setReminderMessage(`Reminder scheduled for ${reminderTime.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.`);
  };

  const copyWhatsAppSummary = async () => {
    setShareCopyError('');
    const shareUrl = buildRouteShareUrl(
      origin,
      destination,
      selectedTimeShift?.departureTime ?? departureTime
    );
    const result = await copyTextToClipboard(
      `${formatWhatsAppSummary(shareInput)}\n\nOpen this commute: ${shareUrl}`
    );
    if (result.ok) {
      setWhatsAppCopied(true);
      window.setTimeout(() => setWhatsAppCopied(false), 2500);
    } else {
      setWhatsAppCopied(false);
      setShareCopyError(COPY_ERROR_MESSAGE);
    }
  };

  const exportCalendarReminder = () => {
    const content = createDepartureReminderIcs({ ...shareInput, eventDate: new Date() });
    const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mumbai-commute-reminder.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <div className="bg-white/95 backdrop-blur-md rounded-3xl p-5 border border-indigo-200 shadow-xl space-y-3">
    <div><h3 className="text-xs font-bold text-slate-900">Share &amp; Calendar Export</h3><p className="mt-1 text-[11px] text-slate-500">Share the active trip or save its recommended departure as a reminder.</p></div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <button onClick={copyWhatsAppSummary} className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2">
        {whatsAppCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        {whatsAppCopied ? 'Copied!' : 'Copy WhatsApp Summary'}
      </button>
      <button onClick={exportCalendarReminder} className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2">
        <Sparkles className="w-4 h-4" />Export .ics Reminder
      </button>
    </div>
    <button type="button" onClick={toggleBrowserReminder} disabled={reminderPending} className="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2">
      <Bell className="w-4 h-4" />{reminderPending ? 'Waiting for permission...' : reminderScheduled ? 'Cancel Browser Reminder' : 'Set Browser Reminder (15 min before)'}
    </button>
    <p className="text-[11px] text-slate-500">Keep this simulator open until the reminder arrives. Leaving it or changing the recommended trip cancels the reminder.</p>
    <p role="status" className="text-[11px] font-medium text-slate-700">{reminderMessage}</p>
    {shareCopyError && <p role="alert" className="text-[11px] font-medium text-rose-600">{shareCopyError}</p>}
  </div>;
};

/** Lists every BEST feeder with its AC / LTD badge and any curtailment or diversion for the selected trip. */
export const BestFeederStatusPanel: React.FC<{ analysisResult: AnalysisResult }> = ({ analysisResult }) => {
  const feeders = analysisResult.feederRoutes;
  if (!feeders || feeders.length === 0) return null;
  return (
    <section aria-labelledby="best-feeder-status-heading" className="bg-white/95 backdrop-blur-md rounded-3xl p-5 border border-amber-200 shadow-xl">
      <h3 id="best-feeder-status-heading" className="text-xs font-bold text-slate-900 mb-1">BEST Feeder Service Status</h3>
      <p className="text-[11px] text-slate-500 mb-3">Service type and current route status (sample data). Curtailed routes are not recommended when they no longer reach your stop.</p>
      <ul className="space-y-2">
        {feeders.map(feeder => (
          <li key={feeder.routeNo} className={`p-2.5 rounded-xl border text-xs space-y-1 ${feeder.status === 'DIVERTED' ? 'bg-rose-50 border-rose-300' : feeder.status === 'CURTAILED' ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'}`}>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-slate-900">{feeder.routeNo}</span>
              <ServiceTypeBadge serviceType={feeder.serviceType} />
              <RouteStatusBadge status={feeder.status} />
              {feeder.recommended && <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">RECOMMENDED</span>}
              {!feeder.servesTrip && <span className="px-1.5 py-0.5 rounded-full bg-slate-700 text-white text-[10px] font-black">NOT FOR THIS TRIP</span>}
            </div>
            <p className="text-[11px] text-slate-600">{feeder.name}</p>
            {feeder.status !== 'ACTIVE' && <p className="text-[11px] font-semibold text-slate-800">{feeder.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
};

interface SimulatorVerdictPanelProps {
  analysisResult: AnalysisResult;
  selectedTimeShift: TimeShiftOption | null;
  onSelectTimeShift: (shift: TimeShiftOption) => void;
  onUseBestTimeShiftInPing: () => void;
}

export const SimulatorVerdictPanel: React.FC<SimulatorVerdictPanelProps> = ({
  analysisResult,
  selectedTimeShift,
  onSelectTimeShift,
  onUseBestTimeShiftInPing,
}) => {
  const [matchedOpen, setMatchedOpen] = useState(true);
  const [filteredOpen, setFilteredOpen] = useState(false);
  const [tone, setTone] = useState<'casual' | 'formal'>('casual');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const handleCopyPing = async () => {
    setCopyError('');
    const timeShiftText = selectedTimeShift ? ` [Recommended departure: ${selectedTimeShift.departureTime} (${selectedTimeShift.label})]` : '';
    const msg = (tone === 'casual' ? analysisResult.statusPingMessage.casual : analysisResult.statusPingMessage.formal) + timeShiftText;
    const result = await copyTextToClipboard(msg);
    if (result.ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
      setCopyError(COPY_ERROR_MESSAGE);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Impact Verdict Banner */}
      <div className={`bg-white/95 backdrop-blur-md rounded-3xl p-5 border shadow-xl relative overflow-hidden ${
        analysisResult.verdict === 'REROUTE NEEDED' ? 'border-rose-200 shadow-rose-500/10' :
        analysisResult.verdict === 'MINOR DELAY' ? 'border-amber-200 shadow-amber-500/10' : 'border-emerald-200 shadow-emerald-500/10'
      }`}>
        <div className={`absolute top-0 left-0 right-0 h-2 ${
          analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-gradient-to-r from-rose-500 to-red-600' :
          analysisResult.verdict === 'MINOR DELAY' ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-emerald-400 to-teal-500'
        }`} />

        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-rose-100 text-rose-600' :
              analysisResult.verdict === 'MINOR DELAY' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
            }`}>
              {analysisResult.verdict === 'REROUTE NEEDED' ? <XCircle className="w-5 h-5" /> :
               analysisResult.verdict === 'MINOR DELAY' ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">Impact Verdict</span>
              <h3 className={`text-base font-black ${
                analysisResult.verdict === 'REROUTE NEEDED' ? 'text-rose-700' :
                analysisResult.verdict === 'MINOR DELAY' ? 'text-amber-700' : 'text-emerald-700'
              }`}>
                {analysisResult.verdict}
              </h3>
            </div>
          </div>

          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border">
            Engine: Local Analyzer (API-Ready)
          </span>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-2xl border text-center mb-3">
          <div>
            <span className="block text-xs font-black text-slate-900">{analysisResult.estimatedDelay}</span>
            <span className="text-[10px] text-slate-500 font-medium">Estimated Delay</span>
          </div>
          <div className="border-x border-slate-200">
            <span className="block text-xs font-black text-slate-900">{analysisResult.matchedCount}</span>
            <span className="text-[10px] text-slate-500 font-medium">Matched Alerts</span>
          </div>
          <div>
            <span className="block text-xs font-black text-slate-900">{analysisResult.filteredCount}</span>
            <span className="text-[10px] text-slate-500 font-medium">Filtered Noise</span>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl mb-3">
          {analysisResult.explanation}
        </p>

        {/* Matched Alerts Accordion */}
        <div className="space-y-2 mb-3">
          <button
            onClick={() => setMatchedOpen(!matchedOpen)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-900 bg-slate-100 p-2.5 rounded-xl"
          >
            <span>Matched Alerts ({analysisResult.matchedCount})</span>
            {matchedOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {matchedOpen && analysisResult.matchedAlerts.length > 0 && (
            <div className="space-y-2 animate-fadeIn">
              {analysisResult.matchedAlerts.map(a => (
                <div key={a.id} className="p-3 rounded-xl bg-white border border-rose-200 shadow-xs space-y-1">
                  <div className="flex items-center space-x-1.5 font-bold text-xs text-rose-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{a.corridor} Line - {a.severity}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">{a.rawText}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Filtered Out Noise Accordion */}
        <div className="mb-2">
          <button
            onClick={() => setFilteredOpen(!filteredOpen)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-700 bg-slate-100 p-2.5 rounded-xl"
          >
            <span>Filtered Out Noise ({analysisResult.filteredCount})</span>
            {filteredOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {filteredOpen && analysisResult.filteredAlerts.length > 0 && (
            <div className="space-y-1.5 mt-2 animate-fadeIn">
              {analysisResult.filteredAlerts.map(f => (
                <div key={f.id} className="p-2.5 rounded-lg bg-slate-50 border text-[11px] space-y-0.5">
                  <span className="font-semibold text-slate-700">{f.ignoreReason}</span>
                  <p className="text-slate-400 truncate">{f.rawText}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. Time-Shift Comparison Matrix */}
      {analysisResult.timeShifts && analysisResult.timeShifts.length > 0 && (
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-5 border border-sky-200 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-sky-500 to-indigo-600" />
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
              <Sliders className="w-3.5 h-3.5 text-sky-600" />
              <span>Time-Shift Comparison Matrix</span>
            </h3>
          </div>
          <p className="text-[11px] text-slate-500 mb-3">Evaluate departure shifts to bypass the mega-block window:</p>

          <div className="space-y-2">
            {analysisResult.timeShifts.map((shift, idx) => {
              const isSelected = selectedTimeShift?.label === shift.label;
              return (
                <div
                  key={idx}
                  onClick={() => onSelectTimeShift(shift)}
                  className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                    shift.isBestWindow 
                      ? 'bg-emerald-50/90 border-emerald-300 shadow-xs' 
                      : isSelected 
                      ? 'bg-sky-50 border-sky-300' 
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <span className="font-bold text-slate-900">{shift.departureTime}</span>
                      <span className="text-[10px] text-slate-500">({shift.label})</span>
                    </div>
                    <span className={`inline-block text-[10px] font-bold mt-0.5 ${shift.status === 'Avoids Block' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {shift.status} (+{shift.delayMins}m)
                    </span>
                  </div>

                  {shift.isBestWindow && (
                    <span className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-black shrink-0">
                      BEST WINDOW
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {selectedTimeShift && (
            <button
              onClick={onUseBestTimeShiftInPing}
              className="mt-3 w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center space-x-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Use Best Time-Shift in Ping</span>
            </button>
          )}
        </div>
      )}

      {analysisResult.stationAccessAdvisories && analysisResult.stationAccessAdvisories.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-amber-950">Station Access Advisory</h3>
                <p className="text-[10px] text-amber-800">Crowd and station access restrictions</p>
              </div>
            </div>
            <span className="rounded-full border border-amber-300 bg-white px-2 py-1 text-[9px] font-bold text-amber-800">
              CURATED DEMO Â· NOT LIVE
            </span>
          </div>

          <div className="space-y-2">
            {analysisResult.stationAccessAdvisories.map((advisory) => (
              <div key={advisory.id} className="rounded-xl border border-amber-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900">{advisory.station}</span>
                  <span className="text-[10px] font-semibold text-amber-800">
                    {advisory.activeWindow.start} â€“ {advisory.activeWindow.end}
                  </span>
                </div>
                <p className="mt-1 text-xs font-bold text-amber-900">{advisory.restriction}</p>
                <p className="text-[10px] text-slate-500">{advisory.accessPoint}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{advisory.message}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Side-by-Side Route vs. Reroute Diff */}
      {analysisResult.reroutes && analysisResult.reroutes.length > 0 && (
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-5 border border-slate-200 shadow-xl">
          <h3 className="text-xs font-bold text-slate-900 mb-2">Side-by-Side Route vs. Reroute Diff</h3>
          <div className="space-y-2">
            {analysisResult.reroutes.map((reroute, idx) => (
              <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-800">{reroute.name}</span>
                    {reroute.feederServiceType && <ServiceTypeBadge serviceType={reroute.feederServiceType} />}
                    {reroute.feederStatus && <RouteStatusBadge status={reroute.feederStatus} />}
                    {reroute.type === 'BEST' && (reroute.peakBufferMins ?? 0) > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 font-semibold text-[10px]">
                        +{reroute.peakBufferMins}m Peak Buffer
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-sky-700 font-bold shrink-0">{reroute.travelTimeMins}m (+{reroute.delayMins}m)</span>
                </div>
                <p className="text-[11px] text-slate-500">{reroute.tradeOff}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3b. BEST feeder service type / status */}
      <BestFeederStatusPanel analysisResult={analysisResult} />

      {/* 4. One-Tap Status Ping */}
      <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-sky-400">One-Tap Status Ping</span>
          <div className="flex items-center space-x-1 bg-slate-800 p-1 rounded-lg text-[10px]">
            <button onClick={() => setTone('casual')} className={`px-2 py-0.5 rounded ${tone === 'casual' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}>Casual</button>
            <button onClick={() => setTone('formal')} className={`px-2 py-0.5 rounded ${tone === 'formal' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}>Formal</button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-800 text-sky-200 font-mono text-[11px] leading-relaxed mb-3">
          "{tone === 'casual' ? analysisResult.statusPingMessage.casual : analysisResult.statusPingMessage.formal}{selectedTimeShift ? ` [Recommended departure: ${selectedTimeShift.departureTime} (${selectedTimeShift.label})]` : ''}"
        </div>

        <button
          onClick={handleCopyPing}
          className="w-full py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-1.5"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied to Clipboard!' : 'Copy Status Ping'}</span>
        </button>
        {copyError && <p role="alert" className="mt-2 text-[11px] font-medium text-rose-300">{copyError}</p>}
      </div>
    </div>
  );
};

