import React, { useEffect, useState } from 'react';
import { getParserDiagnostics } from '../utils/parserDiagnostics';
import { formatCount } from '../utils/formatCount';

export const ParserDiagnostics: React.FC<{ text: string }> = ({ text }) => {
  const [settled, setSettled] = useState(text);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 200);
    return () => clearTimeout(timer);
  }, [text]);

  const { matchedCount, corridors, unmatched } = getParserDiagnostics(settled);

  return (
    <div className="text-[11px] text-slate-400 space-y-1">
      <p aria-live="polite" className="flex flex-wrap gap-x-3 gap-y-1">
        <span>Matched Alerts: <b className="text-emerald-300">{matchedCount}</b></span>
        <span>Affected Corridors: <b className="text-sky-300">{corridors.length}</b>{corridors.length > 0 && ` (${corridors.join(', ')})`}</span>
        <span>Unmatched Lines: <b className={unmatched.length ? 'text-amber-300' : 'text-slate-300'}>{unmatched.length}</b></span>
      </p>
      {unmatched.length > 0 && (
        <details>
          <summary className="cursor-pointer text-amber-300">Show {formatCount(unmatched.length, 'ignored line', 'ignored lines')}</summary>
          <ul className="mt-1 max-h-28 overflow-y-auto space-y-0.5 font-mono break-words">
            {unmatched.map((line, i) => <li key={i}>{line.slice(0, 140)}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
};
