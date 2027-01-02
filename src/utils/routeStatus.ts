import { translate, type Locale } from '../i18n';
import type { AnalysisResult } from '../types/commute';
import { formatCount } from './formatCount';
import type { SupportedLocale } from './localeFormat';

type Summary = {
  reroutes: Pick<AnalysisResult['reroutes'][number], 'travelTimeMins'>[];
  matchedAlerts: Pick<AnalysisResult['matchedAlerts'][number], 'corridor' | 'severity'>[];
  estimatedDelay: string;
  engineMode: AnalysisResult['engineMode'];
};

export function routeStatus(result: Summary, locale: SupportedLocale = 'en-IN'): string {
  const language = locale.slice(0, 2) as Locale;
  const routes = result.reroutes ?? [];
  const alerts = result.matchedAlerts ?? [];
  const messages = [];
  if (result.engineMode === 'fallback') messages.push(translate(language, 'recovery.local'));
  if (routes.length) {
    const fastest = Math.min(...routes.map(route => route.travelTimeMins));
    messages.push(formatCount(routes.length, 'route', 'routes', locale) + ' found.');
    messages.push('Fastest takes ' + formatCount(fastest, 'minute', 'minutes', locale) + '.');
  } else {
    messages.push(translate(language, 'recovery.routes'));
  }
  if (alerts.length) {
    const first = alerts[0];
    messages.push(formatCount(alerts.length, 'disruption', 'disruptions', locale) + '.');
    messages.push(first.corridor + ': ' + first.severity + '.');
    messages.push('Estimated delay: ' + result.estimatedDelay + '.');
  } else {
    messages.push(translate(language, 'recovery.alerts'));
  }
  return messages.join(' ');
}
