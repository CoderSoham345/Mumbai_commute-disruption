import React, { useState } from 'react';
import { Pin } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AdvisoryItem } from '../types/commute';

const STORAGE_KEY = 'aura_pinned_advisories_v1';

function readPins(): Set<string> {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (Array.isArray(stored)) {
      return new Set(stored.filter(id => typeof id === 'string' && id.trim()));
    }
  } catch {
    // Storage can be blocked or contain invalid JSON.
  }
  return new Set();
}

function pinId(alert: AdvisoryItem): string {
  if (!/^adv-\d+$/.test(alert.id)) return alert.id;

  // Local IDs are line numbers. Fingerprint the full report so edits and
  // sample pack changes cannot transfer a pin to the same line in another pack.
  const text = alert.corridor + '|' + (alert.rawText || alert.summary).trim().toLowerCase().replace(/\s+/g, ' ');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  return 'local-' + (hash >>> 0).toString(16);
}

export function AdvisoryList({ alerts }: { alerts: readonly AdvisoryItem[] }) {
  const { t } = useI18n();
  const [pins, setPins] = useState(readPins);
  if (!alerts.length) return null;

  function togglePin(id: string) {
    const next = new Set(pins);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPins(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // Keep the current list usable even when persistence is unavailable.
    }
  }

  // Stable sort preserves the analyzer's order within both groups.
  const rows = alerts.map(alert => {
    const id = pinId(alert);
    return { alert, id, pinned: pins.has(id) };
  }).sort((a, b) => Number(b.pinned) - Number(a.pinned));

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-bold text-slate-300">{t('workbench.advisory.matched')}</h3>
      <ul className="space-y-2">
        {rows.map(({ alert, id, pinned }) => {
          const action = t(pinned ? 'workbench.advisory.unpin' : 'workbench.advisory.pin');
          return (
            <li key={id} className={`flex items-start gap-2 rounded-2xl border p-3 ${
              pinned ? 'border-indigo-400/60 bg-indigo-950/50' : 'border-slate-800 bg-[#111827]/80'
            }`}>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-indigo-300">{alert.corridor} · {alert.severity}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-200 [overflow-wrap:anywhere]">{alert.summary}</p>
              </div>
              <button
                type="button"
                title={action}
                aria-label={`${action} — ${alert.summary}`}
                aria-pressed={pinned}
                onClick={() => togglePin(id)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white aria-pressed:text-indigo-300 focus-visible:outline-2 focus-visible:outline-indigo-300"
              >
                <Pin aria-hidden="true" className="size-4" fill={pinned ? 'currentColor' : 'none'} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
