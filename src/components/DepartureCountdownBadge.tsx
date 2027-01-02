import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatTimeUntilDeparture } from '../utils/departureCountdown.js';
import { getMumbaiClock } from '../utils/mumbaiTime';
import { useI18n } from '../i18n/I18nContext';

interface DepartureCountdownBadgeProps {
  departureTime: string;
  scheduledDate?: string | null;
}

const TICK_INTERVAL_MS = 30_000;

export const DepartureCountdownBadge: React.FC<DepartureCountdownBadgeProps> = ({ departureTime, scheduledDate = null }) => {
  const { t } = useI18n();
  const formatLabel = () => {
    const mumbai = getMumbaiClock(new Date());
    if (scheduledDate && scheduledDate > mumbai.date) {
      return t('pastDeparture.countdownTomorrow', { time: departureTime });
    }
    // formatTimeUntilDeparture reads only local hours/minutes; this proxy carries
    // Mumbai's wall-clock minutes independent of the host timezone.
    const proxy = new Date(2000, 0, 1, Math.floor(mumbai.minutes / 60), mumbai.minutes % 60);
    return formatTimeUntilDeparture(departureTime, proxy);
  };
  const [label, setLabel] = useState<string | null>(formatLabel);

  useEffect(() => {
    setLabel(formatLabel());
    const id = window.setInterval(() => {
      setLabel(formatLabel());
    }, TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [departureTime, scheduledDate, t]);

  if (!label) return null;

  const departed = label.startsWith('Departed');

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
        departed
          ? 'bg-amber-950/60 text-amber-300 border-amber-700/60'
          : 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
      }`}
    >
      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
