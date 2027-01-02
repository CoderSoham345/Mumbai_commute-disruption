import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatTimeUntilDeparture } from '../utils/departureCountdown.js';

interface DepartureCountdownBadgeProps {
  departureTime: string;
}

const TICK_INTERVAL_MS = 30_000;

export const DepartureCountdownBadge: React.FC<DepartureCountdownBadgeProps> = ({ departureTime }) => {
  const [label, setLabel] = useState<string | null>(() => formatTimeUntilDeparture(departureTime));

  useEffect(() => {
    setLabel(formatTimeUntilDeparture(departureTime));
    const id = window.setInterval(() => {
      setLabel(formatTimeUntilDeparture(departureTime));
    }, TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [departureTime]);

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
