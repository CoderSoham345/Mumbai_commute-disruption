import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getMumbaiClock, isPastMumbaiDeparture } from '../utils/mumbaiTime';

interface PastDeparturePillProps {
  departureTime: string;
  scheduledDate?: string | null;
  onShiftToTomorrow: () => void;
  onResetToNow: () => void;
}

export const PastDeparturePill: React.FC<PastDeparturePillProps> = ({
  departureTime,
  scheduledDate = null,
  onShiftToTomorrow,
  onResetToNow,
}) => {
  const { t } = useI18n();
  const [tick, setTick] = useState(() => new Date());

  useEffect(() => {
    setTick(new Date());
    const id = window.setInterval(() => setTick(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const now = tick;
  const mumbai = getMumbaiClock(now);
  const isTomorrow = Boolean(scheduledDate && scheduledDate > mumbai.date);
  const isPast = !isTomorrow && isPastMumbaiDeparture(departureTime, scheduledDate, now);

  if (!isPast && !isTomorrow) return null;

  if (isTomorrow) {
    return (
      <div
        role="status"
        className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-sky-700/70 bg-sky-950/50 px-3 py-2 text-[11px] font-semibold text-sky-200"
      >
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t('pastDeparture.scheduledTomorrow', { date: scheduledDate ?? '', time: departureTime })}</span>
        <button
          type="button"
          onClick={onResetToNow}
          className="rounded-xl border border-slate-600 bg-slate-800/80 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
        >
          {t('pastDeparture.resetToNow')}
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-amber-700/80 bg-amber-950/60 px-3 py-2 text-[11px] text-amber-100"
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span className="font-semibold">{t('pastDeparture.message', { time: departureTime })}</span>
      <button
        type="button"
        onClick={onShiftToTomorrow}
        className="rounded-xl border border-amber-500/60 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30 focus:outline-none focus:ring-2 focus:ring-amber-300"
      >
        {t('pastDeparture.shiftToTomorrow')}
      </button>
      <button
        type="button"
        onClick={onResetToNow}
        className="rounded-xl border border-slate-600 bg-slate-800/80 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
      >
        {t('pastDeparture.resetToNow')}
      </button>
    </div>
  );
};
