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
  MessageSquare,
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  Sliders,
  Bell
} from 'lucide-react';
import { AnalysisResult, TimeShiftOption } from '../types/commute';
import { RouteStatusBadge, ServiceTypeBadge } from './BestRouteBadges';
import { formatWhatsAppSummary } from '../services/commuteAnalyzer';
import { getDepartureReminderTime, requestDepartureReminderPermission, showDepartureReminder } from '../utils/departureReminder';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';
import { createDepartureReminderIcs, downloadIcsFile } from '../utils/icsExport';
import { buildRouteShareUrl } from '../hooks/useRouteQuerySync';
import { buildWhatsAppShareUrl } from '../utils/share';
import {
  currentMumbaiClock,
  formatMumbaiClock,
  getMumbaiClock,
  isPastMumbaiDeparture,
  mumbaiDateOffset,
  parseMumbaiClockMinutes,
} from '../utils/mumbaiTime';
import { PastDeparturePill } from './PastDeparturePill';

interface ShareCalendarExportProps {
  analysisResult: AnalysisResult;
  origin: string;
  destination: string;
  selectedTimeShift: TimeShiftOption | null;
  departureTime: string;
  scheduledDate?: string | null;
  onScheduledDateChange?: (date: string | null) => void;
}

export const ShareCalendarExport: React.FC<ShareCalendarExportProps> = ({
  analysisResult,
  origin,
  destination,
  selectedTimeShift,
  departureTime,
  scheduledDate: scheduledDateProp,
  onScheduledDateChange,
}) => {
  const [whatsAppCopied, setWhatsAppCopied] = useState(false);
  const [shareCopyError, setShareCopyError] = useState('');
  const [calendarError, setCalendarError] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderScheduled, setReminderScheduled] = useState(false);
  const [reminderPending, setReminderPending] = useState(false);
  const [localScheduledDate, setLocalScheduledDate] = useState<string | null>(null);
  const [resetTime, setResetTime] = useState<{ departureTime: string; arrivalTime: string; date: string } | null>(null);
  const reminderTimer = useRef<number | null>(null);
  const reminderRequest = useRef(0);
  const recommended = analysisResult.timeShifts.find(option => option.isBestWindow) ?? selectedTimeShift ?? analysisResult.timeShifts[0] ?? { label: 'Selected departure', departureTime };
  const calendarTrip = selectedTimeShift ?? analysisResult.timeShifts.find(option => option.isBestWindow) ?? analysisResult.timeShifts[0];
  const scheduledDate = scheduledDateProp !== undefined ? scheduledDateProp : localScheduledDate;
  const updateScheduledDate = (date: string | null) => {
    if (scheduledDateProp === undefined) setLocalScheduledDate(date);
    onScheduledDateChange?.(date);
  };
  const exportDepartureTime = resetTime?.departureTime ?? calendarTrip?.departureTime ?? departureTime;
  const exportArrivalTime = resetTime?.arrivalTime ?? calendarTrip?.arrivalTime ?? '';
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
  const shareMessage = `${formatWhatsAppSummary(shareInput)}\n\nOpen this commute: ${buildRouteShareUrl(origin, destination, shareInput.departureTime)}`;

  const copyWhatsAppSummary = async () => {
    setShareCopyError('');
    const result = await copyTextToClipboard(shareMessage);
    if (result.ok) {
      setWhatsAppCopied(true);
      window.setTimeout(() => setWhatsAppCopied(false), 2500);
    } else {
      setWhatsAppCopied(false);
      setShareCopyError(COPY_ERROR_MESSAGE);
    }
  };

  useEffect(() => {
    setResetTime(null);
  }, [selectedTimeShift, calendarTrip?.departureTime, calendarTrip?.arrivalTime]);

  const handleShiftToTomorrow = () => {
    updateScheduledDate(mumbaiDateOffset(new Date(), 1));
  };

  const handleResetToNow = () => {
    const now = new Date();
    const nowClock = currentMumbaiClock(now);
    const depMins = parseMumbaiClockMinutes(calendarTrip?.departureTime ?? nowClock) ?? 0;
    const arrMins = parseMumbaiClockMinutes(calendarTrip?.arrivalTime ?? '');
    const duration = arrMins === null ? 50 : arrMins > depMins ? arrMins - depMins : 1440 - depMins + arrMins;
    const nowMins = parseMumbaiClockMinutes(nowClock) ?? 0;
    setResetTime({
      departureTime: nowClock,
      arrivalTime: formatMumbaiClock(nowMins + duration),
      date: getMumbaiClock(now).date,
    });
    updateScheduledDate(null);
  };

  const exportCalendarReminder = () => {
    if (!calendarTrip) return;
    setCalendarError('');
    try {
      const now = new Date();
      const today = getMumbaiClock(now).date;
      let date: string | undefined;
      if (scheduledDate && scheduledDate > today) {
        date = scheduledDate;
      } else if (resetTime) {
        date = resetTime.date >= today ? resetTime.date : mumbaiDateOffset(now, 1);
      } else if (isPastMumbaiDeparture(exportDepartureTime, scheduledDate, now)) {
        date = mumbaiDateOffset(now, 1);
      }
      downloadIcsFile({
        origin,
        destination,
        departureTime: exportDepartureTime,
        arrivalTime: exportArrivalTime,
        ...(date ? { date } : {}),
        summary: `Commute: ${origin} to ${destination}`,
        description: `AURA Mumbai Commute Intelligence. Departure: ${exportDepartureTime}. Arrival: ${exportArrivalTime}.`
      });
    } catch {
      setCalendarError('Unable to export the trip. Please select a valid commute plan.');
    }
  };

  return (
    <div className="bg-[#111827]/90 backdrop-blur-xl rounded-3xl p-5 border border-indigo-500/30 shadow-2xl space-y-3 text-slate-100">
      <div>
        <h3 className="text-xs font-bold text-white">Share &amp; Calendar Export (.ics)</h3>
        <p className="mt-1 text-[11px] text-slate-400">Export calendar invite with Asia/Kolkata timezone and midnight rollover handling.</p>
      </div>
      {calendarTrip && (
        <PastDeparturePill
          departureTime={exportDepartureTime}
          scheduledDate={scheduledDate}
          onShiftToTomorrow={handleShiftToTomorrow}
          onResetToNow={handleResetToNow}
        />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button onClick={copyWhatsAppSummary} className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-lg">
          {whatsAppCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {whatsAppCopied ? 'Copied!' : 'Copy WhatsApp Summary'}
        </button>
        <a href={buildWhatsAppShareUrl(shareMessage)} target="_blank" rel="noopener noreferrer" className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-lg">
          <MessageSquare className="w-4 h-4" />Send on WhatsApp
        </a>
        <button onClick={exportCalendarReminder} disabled={!calendarTrip} className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-lg">
          <Sparkles className="w-4 h-4" />Export .ics Reminder
        </button>
      </div>
      {!calendarTrip && <p className="text-[11px] text-slate-400">Select a commute plan with departure and arrival times to export.</p>}
      {calendarError && <p role="alert" className="text-[11px] font-medium text-rose-400">{calendarError}</p>}
      {shareCopyError && <p role="alert" className="text-[11px] font-medium text-rose-400">{shareCopyError}</p>}
    </div>
  );
};

export const BestFeederStatusPanel: React.FC<{ analysisResult: AnalysisResult }> = ({ analysisResult }) => {
  const feeders = analysisResult.feederRoutes;
  if (!feeders || feeders.length === 0) return null;
  return (
    <section aria-labelledby="best-feeder-status-heading" className="bg-[#111827]/90 backdrop-blur-xl rounded-3xl p-5 border border-amber-500/30 shadow-2xl text-slate-100">
      <h3 id="best-feeder-status-heading" className="text-xs font-bold text-white mb-1">BEST Feeder Service Status</h3>
      <p className="text-[11px] text-slate-400 mb-3">Service type and current route status. Curtailed routes are not recommended when they no longer reach your stop.</p>
      <ul className="space-y-2">
        {feeders.map(feeder => (
          <li key={feeder.routeNo} className={`p-2.5 rounded-xl border text-xs space-y-1 ${feeder.status === 'DIVERTED' ? 'bg-rose-950/60 border-rose-800 text-rose-200' : feeder.status === 'CURTAILED' ? 'bg-amber-950/60 border-amber-800 text-amber-200' : 'bg-[#0b0f19] border-slate-800 text-slate-200'}`}>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-white">{feeder.routeNo}</span>
              <ServiceTypeBadge serviceType={feeder.serviceType} />
              <RouteStatusBadge status={feeder.status} />
              {feeder.recommended && <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">RECOMMENDED</span>}
            </div>
            <p className="text-[11px] text-slate-400">{feeder.name}</p>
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
    <div className="space-y-5 text-slate-100">
      <div className={`bg-[#111827]/90 backdrop-blur-xl rounded-3xl p-5 border shadow-2xl relative overflow-hidden ${
        analysisResult.verdict === 'REROUTE NEEDED' ? 'border-rose-500/40' :
        analysisResult.verdict === 'MINOR DELAY' ? 'border-amber-500/40' : 'border-emerald-500/40'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-rose-500/20 text-rose-400' :
              analysisResult.verdict === 'MINOR DELAY' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'
            }`}>
              {analysisResult.verdict === 'REROUTE NEEDED' ? <XCircle className="w-5 h-5" /> :
               analysisResult.verdict === 'MINOR DELAY' ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">Impact Verdict</span>
              <h3 className={`text-base font-black ${
                analysisResult.verdict === 'REROUTE NEEDED' ? 'text-rose-400' :
                analysisResult.verdict === 'MINOR DELAY' ? 'text-amber-400' : 'text-emerald-400'
              }`}>
                {analysisResult.verdict}
              </h3>
            </div>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-300 leading-relaxed bg-[#0b0f19] p-3 rounded-xl border border-slate-800">
          {analysisResult.explanation}
        </p>
      </div>
    </div>
  );
};
