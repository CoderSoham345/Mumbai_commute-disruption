import { useEffect } from 'react';
import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';

export interface RouteQueryState {
  origin: string;
  destination: string;
  travelTime: string;
}

export const DEFAULT_ROUTE: RouteQueryState = {
  origin: 'Bhandup',
  destination: 'CSMT',
  travelTime: '12:30 PM',
};

const corridorNames: Record<string, string> = {
  Central: 'Central Line',
  Western: 'Western Line',
  Harbour: 'Harbour Line',
  BEST: 'BEST Bus Hubs & Corridors',
};

const validTime = (value: string) =>
  /^(0[1-9]|1[0-2]):[0-5]\d\s(AM|PM)$/i.test(value.trim());

export function getInitialRouteState(): RouteQueryState {
  if (typeof window === 'undefined') return DEFAULT_ROUTE;

  const params = new URLSearchParams(window.location.search);
  const origin = params.get('origin') ?? DEFAULT_ROUTE.origin;
  const destination = params.get('dest') ?? DEFAULT_ROUTE.destination;
  const travelTime = params.get('time') ?? DEFAULT_ROUTE.travelTime;
  const requestedCorridor = params.get('corridor');

  const matchingCorridors = Object.entries(CORRIDOR_STATIONS).filter(
    ([, stations]) =>
      stations.includes(origin) && stations.includes(destination)
  );

  const selectedCorridor = requestedCorridor
    ? corridorNames[requestedCorridor]
    : undefined;

  const validCorridor = selectedCorridor
    ? matchingCorridors.some(([line]) => line === selectedCorridor)
    : matchingCorridors.length > 0;

  if (
    !validCorridor ||
    !validTime(travelTime) ||
    origin === destination
  ) {
    return DEFAULT_ROUTE;
  }

  return { origin, destination, travelTime: travelTime.trim() };
}

export function buildRouteShareUrl(
  origin: string,
  destination: string,
  travelTime: string
): string {
  const matching = Object.entries(CORRIDOR_STATIONS).find(
    ([, stations]) =>
      stations.includes(origin) && stations.includes(destination)
  );

  const corridor = matching
    ? Object.entries(corridorNames).find(([, name]) => name === matching[0])?.[0]
    : '';

  const params = new URLSearchParams({
    origin,
    dest: destination,
    corridor: corridor ?? '',
    time: travelTime,
  });

  return `https://auramumbaicommute.vercel.app/?${params.toString()}`;
}

export function useRouteQuerySync(
  origin: string,
  destination: string,
  travelTime: string
): void {
  useEffect(() => {
    if (!origin || !destination || !validTime(travelTime)) return;

    const matching = Object.entries(CORRIDOR_STATIONS).find(
      ([, stations]) =>
        stations.includes(origin) && stations.includes(destination)
    );

    const corridor = matching
      ? Object.entries(corridorNames).find(([, name]) => name === matching[0])?.[0]
      : '';

    const params = new URLSearchParams({
      origin,
      dest: destination,
      corridor: corridor ?? '',
      time: travelTime,
    });

    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}${window.location.hash}`
    );
  }, [origin, destination, travelTime]);
}
