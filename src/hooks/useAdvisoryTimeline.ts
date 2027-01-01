/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { pruneStaleAdvisories, syncAdvisoryTimeline } from '../utils/advisoryTimeline';

const AGE_REFRESH_MS = 60_000;

/** Tracks when each advisory in `rawText` appeared and refreshes `nowMs` so age labels stay current. */
export function useAdvisoryTimeline(rawText: string) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [entries, setEntries] = useState(() => syncAdvisoryTimeline([], rawText, nowMs));

  useEffect(() => {
    const now = Date.now();
    setNowMs(now);
    setEntries((previous) => syncAdvisoryTimeline(previous, rawText, now));
  }, [rawText]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), AGE_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  /** Returns `latestText` without its stale advisories. */
  const pruneStale = (latestText: string): string => {
    const now = Date.now();
    return pruneStaleAdvisories(syncAdvisoryTimeline(entries, latestText, now), now);
  };

  return { entries, nowMs, pruneStale };
}
