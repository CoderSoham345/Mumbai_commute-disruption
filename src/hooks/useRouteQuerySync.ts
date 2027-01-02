import { useEffect } from 'react';
import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import type { WeatherMode } from '../types/commute';

export interface RouteQueryState {
  origin: string;
  destination: string;
  travelTime: string;
  weatherMode: WeatherMode;
}

export const DEFAULT_ROUTE: RouteQueryState = {
  origin: 'Bhandup',
  destination: 'CSMT',
  travelTime: '12:30 PM',
  weatherMode: 'normal',
};

const validStations = new Set(Object.values(CORRIDOR_STATIONS).flat());
const weatherModes = new Set<WeatherMode>(['normal', 'light_rain', 'heavy_rain']);

const validTime = (value: string) =>
  /^(0?[1-9]|1[0-2]):[0-5]\d\s(AM|PM)$/i.test(value.trim());

const validWeatherMode = (value: string | null): value is WeatherMode =>
  value !== null && weatherModes.has(value as WeatherMode);

export function getInitialRouteState(): RouteQueryState {
  if (typeof window === 'undefined') return DEFAULT_ROUTE;

  const params = new URLSearchParams(window.location.search);
  const requestedOrigin = params.get('origin')?.trim() ?? '';
  const requestedDestination = params.get('dest')?.trim() ?? '';
  const requestedTime = params.get('time')?.trim() ?? '';
  const origin = validStations.has(requestedOrigin) ? requestedOrigin : DEFAULT_ROUTE.origin;
  let destination = validStations.has(requestedDestination) ? requestedDestination : DEFAULT_ROUTE.destination;

  if (origin === destination) {
    destination = origin === DEFAULT_ROUTE.destination ? DEFAULT_ROUTE.origin : DEFAULT_ROUTE.destination;
  }

  const weather = params.get('weather');
  return {
    origin,
    destination,
    travelTime: validTime(requestedTime) ? requestedTime : DEFAULT_ROUTE.travelTime,
    weatherMode: validWeatherMode(weather) ? weather : DEFAULT_ROUTE.weatherMode,
  };
}

export function buildRouteShareUrl(
  origin: string,
  destination: string,
  travelTime: string,
  weatherMode: WeatherMode = 'normal'
): string {
  const params = new URLSearchParams();
  if (origin) params.set('origin', origin);
  if (destination) params.set('dest', destination);
  if (travelTime) params.set('time', travelTime);
  if (weatherMode) params.set('weather', weatherMode);

  const baseUrl = typeof window === 'undefined'
    ? 'https://auramumbaicommute.vercel.app/'
    : `${window.location.origin}${window.location.pathname}`;
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  const query = params.toString();
  return `${baseUrl}${query ? `?${query}` : ''}${hash}`;
}

export function buildStationShareUrl(stationId: string): string {
  const params = new URLSearchParams();
  params.set('tab', 'map');
  params.set('station', stationId.trim().toLowerCase());

  const baseUrl = typeof window === 'undefined'
    ? 'https://auramumbaicommute.vercel.app/'
    : `${window.location.origin}${window.location.pathname}`;
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  return `${baseUrl}?${params.toString()}${hash}`;
}

export function useRouteQuerySync(
  origin: string,
  destination: string,
  travelTime: string,
  weatherMode: WeatherMode
): void {
  useEffect(() => {
    const existing = new URLSearchParams(window.location.search);
    const params = new URLSearchParams();
    const tab = existing.get('tab');
    const station = existing.get('station');
    if (tab) params.set('tab', tab);
    if (station) params.set('station', station);
    if (origin) params.set('origin', origin);
    if (destination) params.set('dest', destination);
    if (validTime(travelTime)) params.set('time', travelTime.trim());
    if (weatherModes.has(weatherMode)) params.set('weather', weatherMode);
    const query = params.toString();

    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
  }, [origin, destination, travelTime, weatherMode]);
}
