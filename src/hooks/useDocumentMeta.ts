import { useEffect } from 'react';
import { areSameStation } from '../utils/stationSelect';
import { DEFAULT_ROUTE } from './useRouteQuerySync';

export const DEFAULT_TITLE = 'AURA — Mumbai Commute Intelligence';
export const DEFAULT_DESCRIPTION =
  'Real-time Mumbai suburban railway and BEST bus commute disruption diff, intelligent reroute simulator, and status ping studio.';

export interface DocumentMeta {
  title: string;
  description: string;
}

/** Returns the page title and description for a route, or the defaults when no route is chosen. */
export function buildDocumentMeta(origin: string, destination: string, travelTime: string): DocumentMeta {
  const from = origin.trim();
  const to = destination.trim();
  const time = travelTime.trim();

  // Resetting the planner restores DEFAULT_ROUTE, so it counts as "no route chosen".
  const isDefaultRoute =
    from === DEFAULT_ROUTE.origin && to === DEFAULT_ROUTE.destination && time === DEFAULT_ROUTE.travelTime;

  if (!from || !to || areSameStation(from, to) || isDefaultRoute) {
    return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION };
  }

  return {
    title: `${from} → ${to}${time ? ` (${time})` : ''} | AURA`,
    description: `Live disruptions, reroutes and departure options for ${from} to ${to}${time ? ` at ${time}` : ''} on Mumbai local trains and BEST buses.`,
  };
}

/** Writes the title and description to the page, skipping values that have not changed. */
export function applyDocumentMeta(doc: Pick<Document, 'title' | 'querySelector'>, meta: DocumentMeta): void {
  if (doc.title !== meta.title) doc.title = meta.title;

  const tag = doc.querySelector('meta[name="description"]');
  if (tag && tag.getAttribute('content') !== meta.description) {
    tag.setAttribute('content', meta.description);
  }
}

/** Keeps the browser tab in sync with the active route. Holds no state, so it never causes a re-render. */
export function useDocumentMeta(origin: string, destination: string, travelTime: string): void {
  useEffect(() => {
    applyDocumentMeta(document, buildDocumentMeta(origin, destination, travelTime));
  }, [origin, destination, travelTime]);
}
