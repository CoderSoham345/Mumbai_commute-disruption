import React from 'react';
import { formatCount } from '../utils/formatCount';

export const MergedNoticesNote: React.FC<{ count?: number }> = ({ count = 0 }) =>
  count > 0 ? (
    <p role="status" className="text-[11px] text-slate-500">
      {formatCount(count, 'duplicate notice', 'duplicate notices')} merged
    </p>
  ) : null;
