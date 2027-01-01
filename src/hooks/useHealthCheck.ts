import { useCallback, useEffect, useRef, useState } from 'react';

export type HealthStatus = 'idle' | 'checking' | 'healthy' | 'stale' | 'offline' | 'recovering';

export type IngestStatus = 'ok' | 'stale' | 'error';

export type HealthIssueKind =
  | 'browser-offline'
  | 'service-unavailable'
  | 'ingest-stale'
  | 'ingest-error';

export interface HealthCheckResponse {
  ok: boolean;
  status?: number;
  error?: string;
  aborted?: boolean;
  ingestStatus?: IngestStatus;
  cacheAgeSeconds?: number;
  lastIngestIST?: string;
  activeIncidentCount?: number;
}

export interface HealthCheckState {
  status: HealthStatus;
  isRetrying: boolean;
  isBrowserOffline: boolean;
  ingestStatus: IngestStatus | null;
  cacheAgeSeconds: number | null;
  lastIngestIST: string | null;
  activeIncidentCount: number | null;
  lastError: string | null;
  lastCheckedAt: number | null;
}

export interface UseHealthCheckOptions {
  baseUrl?: string;
  enabled?: boolean;
  intervalMs?: number;
  timeoutMs?: number;
  checkOnMount?: boolean;
}

export interface HealthCheckControllerOptions {
  baseUrl?: string;
  intervalMs?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  networkTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  onStateChange: (state: HealthCheckState) => void;
}

const DEFAULT_INTERVAL_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 5_000;

const INITIAL_STATE: HealthCheckState = {
  status: 'idle',
  isRetrying: false,
  isBrowserOffline: false,
  ingestStatus: null,
  cacheAgeSeconds: null,
  lastIngestIST: null,
  activeIncidentCount: null,
  lastError: null,
  lastCheckedAt: null,
};

export function getHealthIssueKind(state: HealthCheckState): HealthIssueKind | null {
  if (state.isBrowserOffline) return 'browser-offline';
  if (state.status === 'offline' || (state.status === 'recovering' && state.lastError !== null)) {
    return 'service-unavailable';
  }
  if (
    state.status === 'stale' ||
    (state.status === 'recovering' && (state.ingestStatus === 'stale' || state.ingestStatus === 'error'))
  ) {
    return state.ingestStatus === 'error' ? 'ingest-error' : 'ingest-stale';
  }
  return null;
}

function parseHealthPayload(
  data: unknown
): Pick<HealthCheckResponse, 'ingestStatus' | 'cacheAgeSeconds' | 'lastIngestIST' | 'activeIncidentCount'> {
  if (!data || typeof data !== 'object') return {};
  const payload = data as Record<string, unknown>;
  const parsed: Pick<HealthCheckResponse, 'ingestStatus' | 'cacheAgeSeconds' | 'lastIngestIST' | 'activeIncidentCount'> = {};
  if (payload.lastIngestStatus === 'ok' || payload.lastIngestStatus === 'stale' || payload.lastIngestStatus === 'error') {
    parsed.ingestStatus = payload.lastIngestStatus;
  }
  if (typeof payload.cacheAgeSeconds === 'number' && Number.isFinite(payload.cacheAgeSeconds) && payload.cacheAgeSeconds >= 0) {
    parsed.cacheAgeSeconds = payload.cacheAgeSeconds;
  }
  if (typeof payload.lastIngestIST === 'string' && payload.lastIngestIST.trim()) {
    parsed.lastIngestIST = payload.lastIngestIST;
  }
  if (typeof payload.activeIncidentCount === 'number' && Number.isFinite(payload.activeIncidentCount) && payload.activeIncidentCount >= 0) {
    parsed.activeIncidentCount = payload.activeIncidentCount;
  }
  return parsed;
}

export function buildHealthUrl(baseUrl = ''): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '');
  return `${normalized}/api/health`;
}

export async function checkBackendHealth(
  baseUrl = '',
  options?: { timeoutMs?: number; signal?: AbortSignal; fetchImpl?: typeof fetch }
): Promise<HealthCheckResponse> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      return { ok: false, aborted: true };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchImpl(buildHealthUrl(baseUrl), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.ok) {
      let payload: Pick<HealthCheckResponse, 'ingestStatus' | 'cacheAgeSeconds' | 'lastIngestIST' | 'activeIncidentCount'> = {};
      try {
        payload = parseHealthPayload(await response.json());
      } catch (parseErr) {
        if (timedOut || options?.signal?.aborted || (parseErr instanceof Error && parseErr.name === 'AbortError')) {
          throw parseErr;
        }
      }
      return { ok: true, status: response.status, ...payload };
    }

    return {
      ok: false,
      status: response.status,
      error: `Health check failed with HTTP ${response.status}.`,
    };
  } catch (err) {
    if (timedOut) {
      return { ok: false, error: 'Health check request timed out.' };
    }
    if (options?.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      return { ok: false, aborted: true };
    }
    const message = err instanceof Error && err.message ? err.message : 'Network connection failed.';
    return { ok: false, error: message };
  } finally {
    clearTimeout(timeoutId);
    options?.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export function createHealthCheckController(options: HealthCheckControllerOptions) {
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let baseUrl = options.baseUrl ?? '';
  let destroyed = false;
  let browserOffline = false;
  let listenersAttached = false;
  let inFlight: AbortController | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  let state: HealthCheckState = { ...INITIAL_STATE };

  const emit = (next: HealthCheckState) => {
    if (destroyed) return;
    if (
      state.status === next.status &&
      state.isRetrying === next.isRetrying &&
      state.isBrowserOffline === next.isBrowserOffline &&
      state.ingestStatus === next.ingestStatus &&
      state.cacheAgeSeconds === next.cacheAgeSeconds &&
      state.lastIngestIST === next.lastIngestIST &&
      state.activeIncidentCount === next.activeIncidentCount &&
      state.lastError === next.lastError &&
      state.lastCheckedAt === next.lastCheckedAt
    ) {
      return;
    }
    state = next;
    options.onStateChange(state);
  };

  const clearScheduled = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleNext = () => {
    clearScheduled();
    if (destroyed || browserOffline) return;
    timerId = setTimeout(() => {
      timerId = null;
      void runCheck(false);
    }, intervalMs);
  };

  const runCheck = async (isManual: boolean): Promise<boolean> => {
    if (destroyed) return false;
    if (!isManual && (browserOffline || (options.isOnline && !options.isOnline()))) {
      browserOffline = true;
      clearScheduled();
      emit({
        ...state,
        status: 'offline',
        isBrowserOffline: true,
        isRetrying: false,
        lastError: null,
      });
      return false;
    }
    // Prevent overlapping scheduled polls and duplicate manual retries.
    if (inFlight) return false;

    clearScheduled();
    const controller = new AbortController();
    inFlight = controller;

    const nextStatus: HealthStatus =
      state.status === 'offline' || state.status === 'stale' ? 'recovering' : 'checking';

    emit({
      ...state,
      status: isManual ? nextStatus : state.status === 'idle' ? 'checking' : state.status,
      isRetrying: isManual,
    });

    try {
      const result = await checkBackendHealth(baseUrl, {
        timeoutMs,
        signal: controller.signal,
        fetchImpl: options.fetchImpl,
      });

      if (destroyed || controller.signal.aborted || result.aborted) {
        return false;
      }

      const checkedAt = Date.now();
      if (result.ok) {
        browserOffline = false;
        const ingestDegraded = result.ingestStatus === 'stale' || result.ingestStatus === 'error';
        emit({
          status: ingestDegraded ? 'stale' : 'healthy',
          isRetrying: false,
          isBrowserOffline: false,
          ingestStatus: result.ingestStatus ?? null,
          cacheAgeSeconds: result.cacheAgeSeconds ?? null,
          lastIngestIST: result.lastIngestIST ?? null,
          activeIncidentCount: result.activeIncidentCount ?? null,
          lastError: null,
          lastCheckedAt: checkedAt,
        });
        return true;
      }

      emit({
        status: 'offline',
        isRetrying: false,
        isBrowserOffline: browserOffline || (options.isOnline ? !options.isOnline() : false),
        ingestStatus: null,
        cacheAgeSeconds: null,
        lastIngestIST: null,
        activeIncidentCount: null,
        lastError: result.error ?? 'Backend service is unavailable.',
        lastCheckedAt: checkedAt,
      });
      return false;
    } finally {
      if (inFlight === controller) {
        inFlight = null;
        if (
          !destroyed &&
          !controller.signal.aborted &&
          !browserOffline &&
          (!options.isOnline || options.isOnline())
        ) {
          scheduleNext();
        }
      }
    }
  };

  const handleOffline = () => {
    if (destroyed) return;
    browserOffline = true;
    clearScheduled();
    inFlight?.abort();
    inFlight = null;
    emit({
      ...state,
      status: 'offline',
      isBrowserOffline: true,
      isRetrying: false,
      lastError: null,
    });
  };

  const handleOnline = () => {
    if (destroyed) return;
    browserOffline = false;
    emit({
      ...state,
      isBrowserOffline: false,
      status: state.status === 'offline' ? 'recovering' : state.status,
    });
    void runCheck(false);
  };

  const attachNetworkListeners = () => {
    if (listenersAttached || !options.networkTarget) return;
    options.networkTarget.addEventListener('online', handleOnline);
    options.networkTarget.addEventListener('offline', handleOffline);
    listenersAttached = true;
  };

  const detachNetworkListeners = () => {
    if (!listenersAttached || !options.networkTarget) return;
    options.networkTarget.removeEventListener('online', handleOnline);
    options.networkTarget.removeEventListener('offline', handleOffline);
    listenersAttached = false;
  };

  return {
    getState: () => state,
    setBaseUrl: (nextBaseUrl: string) => {
      baseUrl = nextBaseUrl;
    },
    start: (checkImmediately = true) => {
      destroyed = false;
      attachNetworkListeners();
      browserOffline = options.isOnline ? !options.isOnline() : false;
      if (browserOffline) {
        clearScheduled();
        emit({
          ...state,
          status: 'offline',
          isBrowserOffline: true,
          isRetrying: false,
          lastError: null,
        });
        return;
      }
      if (checkImmediately) {
        void runCheck(false);
      } else {
        scheduleNext();
      }
    },
    retry: () => runCheck(true),
    stop: () => {
      destroyed = true;
      detachNetworkListeners();
      clearScheduled();
      inFlight?.abort();
      inFlight = null;
    },
  };
}

export function useHealthCheck(options: UseHealthCheckOptions = {}) {
  const {
    baseUrl = '',
    enabled = true,
    intervalMs = DEFAULT_INTERVAL_MS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    checkOnMount = true,
  } = options;

  const [state, setState] = useState<HealthCheckState>(INITIAL_STATE);

  const controllerRef = useRef<ReturnType<typeof createHealthCheckController> | null>(null);

  useEffect(() => {
    if (!enabled) {
      controllerRef.current?.stop();
      controllerRef.current = null;
      setState(INITIAL_STATE);
      return;
    }

    const controller = createHealthCheckController({
      baseUrl,
      intervalMs,
      timeoutMs,
      isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
      networkTarget: typeof window !== 'undefined' ? window : null,
      onStateChange: setState,
    });
    controllerRef.current = controller;
    controller.start(checkOnMount);

    return () => {
      controller.stop();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [baseUrl, enabled, intervalMs, timeoutMs, checkOnMount]);

  const retry = useCallback(() => {
    if (!controllerRef.current) return Promise.resolve(false);
    return controllerRef.current.retry();
  }, []);

  const issueKind = getHealthIssueKind(state);
  const isOffline = issueKind === 'browser-offline' || issueKind === 'service-unavailable';
  const isStale = issueKind === 'ingest-stale' || issueKind === 'ingest-error';
  const isHealthy = state.status === 'healthy';

  return {
    ...state,
    issueKind,
    isOffline,
    isStale,
    isHealthy,
    retry,
  };
}
