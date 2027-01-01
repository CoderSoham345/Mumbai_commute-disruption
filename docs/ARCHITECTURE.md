# Architecture & Data-Flow Guide

Technical onboarding guide for **AURA — Mumbai Commute Disruption** (`Mumbai_commute-disruption`). This document describes the verified repository structure, runtime behavior, data flows, backend boundaries, and contributor conventions directly from the source code.

> Looking for contribution rules and PR etiquette? See [CONTRIBUTING.md](../CONTRIBUTING.md). For project overview and setup, see [README.md](../README.md).

---

## 1. Project Overview

AURA is a client-first React and TypeScript web application that helps Mumbai commuters evaluate suburban railway (**Central**, **Western**, **Harbour**, **Trans-Harbour**) and **BEST feeder-bus** disruptions for a specific trip, departure time, buffer window, and weather mode.

The repository consists of five technical areas:

- **Frontend application (`src/main.tsx`, `src/App.tsx`, `src/components/`, `src/hooks/`)**: A five-tab workspace (Route Workbench, Interactive Map, Live Schedules, Disruption Diff & Simulator, Status Ping Studio) with URL query synchronization, keyboard shortcuts, an error boundary, and a dismissible connectivity/health status banner.
- **Commute analysis & domain logic (`src/services/`, `src/utils/`, `src/engine/`)**: Client-side advisory matching, direction/track filtering, BEST feeder assessment, departure time-shift suggestions, static monsoon waterlogging risk scoring, crowd-comfort heuristics, and share/export formatters.
- **Transit & supporting datasets (`src/data/`)**: Static station orderings, schematic map nodes/lines, BEST bus routes, default advisory packs, `localStorage`-backed commute presets, and curated waterlogging hotspots.
- **Backend & serverless APIs (`server.ts`, `api/`, `vercel.json`)**: Two separate implementations — an Express + Vite dev/runtime server (`server.ts`) that serves `/api/health` and `POST /api/analyze`, and Vercel serverless handlers (`api/`) that manage cached advisory ingestion and health reporting.
- **Automated testing (`tests/`)**: 22 TypeScript test files executed with `tsx --test tests/*.test.ts`, combining unit, API, and `jsdom`/React component tests.

By default, the frontend runs in **client-first mode** (`useBackend = false`), executing commute analysis directly in the browser via `analyzeCommuteLocal()` without requiring a backend. When the optional custom backend toggle is enabled in API Settings, requests go to `POST /api/analyze` and fall back locally if the backend is unavailable or lacks Monsoon / Rain Mode support.

---

## 2. Technology Stack

Technologies verified in `package.json`, `tsconfig.json`, `vite.config.ts`, `vercel.json`, and source files:

| Technology | Role |
| --- | --- |
| **React 19** (`react`, `react-dom`) | UI rendering, lazy-loaded workspace tabs (`React.lazy` / `Suspense`), hooks, and client state. |
| **TypeScript** (`typescript`, `tsx`) | Static typing (`tsc --noEmit`), server execution (`tsx server.ts`), and test execution (`tsx --test`). |
| **Vite** (`vite`, `@vitejs/plugin-react`) | Frontend bundling (`vite build`), preview server (`vite preview`), and SPA middleware inside `server.ts`. |
| **Tailwind CSS 4** (`tailwindcss`, `@tailwindcss/vite`, `autoprefixer`) | Utility-first styling loaded via the Vite plugin and `src/index.css`. |
| **Lucide React** (`lucide-react`) | UI icons across navigation, banners, badges, map controls, and cards. |
| **Express** (`express`) | Local/Node server in `server.ts` exposing `GET /api/health`, `POST /api/analyze`, and Vite middleware. |
| **Node.js built-in test runner & `jsdom`** (`jsdom`, `@types/jsdom`) | Automated unit, API, and DOM component tests in `tests/*.test.ts`. |
| **Vercel** (`vercel.json`, `api/`) | Serverless API handlers and scheduled cron configuration (`/api/ingest`). |

> Note: `package.json` also lists `@google/genai`, `dotenv`, `motion`, and `esbuild`, though `@google/genai` and `motion` are not currently imported in `src/`, `api/`, or `server.ts`.

---

## 3. Repository Structure

```text
Mumbai_commute-disruption/
├── src/
│   ├── main.tsx                 # Browser entry point mounting <App /> into #root
│   ├── App.tsx                  # Workspace state, navigation, analysis orchestration, API modal
│   ├── index.css                # Tailwind stylesheet entry
│   ├── components/              # Five workspace views and reusable UI components
│   ├── data/                    # Static transit datasets, presets, and waterlogging hotspots
│   ├── engine/                  # Interchange graph and multi-leg trip splitter (standalone modules)
│   ├── hooks/                   # Health polling, URL query sync, and outside-click hooks
│   ├── services/                # Analysis client/local engine, waterlogging risk, KV cache/ingestor
│   ├── types/                   # Shared TypeScript interfaces and union types (commute.ts)
│   └── utils/                   # Pure formatters, parsers, validators, clipboard, ICS, accessibility
├── api/
│   ├── analyze.ts               # Vercel handler returning cached advisory snapshot (rate-limited)
│   ├── health.ts                # Vercel handler returning cache age and last ingestion status
│   └── ingest.ts                # Vercel handler running feed ingestion into module-level memory cache
├── server.ts                    # Express server exposing /api/health, POST /api/analyze, and Vite SPA
├── tests/                       # 22 *.test.ts suites (unit, API, and jsdom/React component tests)
├── docs/
│   ├── ARCHITECTURE.md          # This guide
│   └── banner.svg               # Repository banner asset
├── public/
│   └── assets/aistudio/         # Preview screenshots and reference assets
├── .github/
│   └── workflows/auto-claim.yml # GitHub Actions issue auto-claim workflow (max 2 open issues)
├── index.html                   # HTML shell loading /src/main.tsx
├── vercel.json                  # Vercel cron schedule for /api/ingest
├── vite.config.ts               # Vite plugins, @ alias, asset copy hook, HMR config
├── tsconfig.json                # TypeScript compiler options (noEmit, bundler resolution)
├── package.json                 # Scripts and dependencies
├── .env.example                 # Environment variable template
├── README.md                    # Project overview and quick start
└── CONTRIBUTING.md              # Contribution rules and local setup
```

| Directory / File | Responsibility | Avoid putting here |
| --- | --- | --- |
| `src/components/` | React views and reusable UI components (stateful UI interactions or prop-driven presentation). | Duplicate commute-matching algorithms or raw transit datasets. |
| `src/hooks/` | Reusable React lifecycle and browser-integration hooks (`useHealthCheck`, `useRouteQuerySync`, `useOutsideClick`). | Domain datasets or one-off JSX layouts. |
| `src/services/` | Core commute analysis, backend client/fallback, waterlogging risk scoring, and cache/feed service modules. | React components or direct DOM manipulation. |
| `src/data/` | Static Mumbai transit stations, corridors, BEST routes, advisory packs, hotspots, and `localStorage` preset storage. | Network calls or React state hooks. |
| `src/engine/` | Interchange topology (`interchangeGraph.ts`) and cross-corridor leg splitting (`multiLegAnalyzer.ts`). | UI rendering code. |
| `src/types/` | Shared domain and API TypeScript contracts (`src/types/commute.ts`). | Runtime logic or side effects. |
| `src/utils/` | Small pure helpers (time parsing, advisory normalization, formatting, clipboard, ICS export, keyboard shortcuts). | Large feature components or stateful singletons. |
| `api/` | Vercel serverless HTTP handlers (separate from `server.ts`). | Client-side React code. |
| `server.ts` | Express app factory (`createApp()`) and Vite middleware startup for local development/Node hosting. | Frontend components. |
| `tests/` | Automated `tsx --test` test files verifying utilities, services, API contracts, and components. | Production runtime code. |
| `public/assets/aistudio/` | Static preview screenshots and legacy reference asset. | Active application modules. |

---

## 4. Application Architecture

### Module layers and responsibilities

- **Entry point (`src/main.tsx`)**: Calls `createRoot(document.getElementById('root')!).render(<App />)` and imports `src/index.css`.
- **Top-level orchestrator (`src/App.tsx`)**:
  - Owns workspace state: `activeView` (1–5), `origin`, `destination`, `travelTime` (initialized via `getInitialRouteState()`), `bufferMinutes`, `modeFilter`, `rawAdvisoriesText`, `weatherMode`, `useBackend`, `backendBaseUrl`, `analysisResult`, `isLoading`, `selectedTimeShift`, `selectedTrip`, `plannerStepRequest`, `resultsFocusTrigger`, and screen-reader `announcement`.
  - Syncs `origin`, `destination`, and `travelTime` to the URL query string via `useRouteQuerySync`.
  - Runs `useHealthCheck` unconditionally against `backendBaseUrl` when `useBackend` is enabled, or same-origin `''` otherwise.
  - Handles global keyboard shortcuts (`Alt+1`–`Alt+5` view switching, `Alt+S` station swap) through `src/utils/workspaceAccessibility.ts`.
  - Keeps `OverviewWorkbench` in the main bundle and lazy-loads views 2–5 (`TransitMapView`, `SchedulesView`, `DiffSimulatorView`, `StatusPingView`) inside `<ErrorBoundary>` and `<Suspense>`.
- **UI layer (`src/components/`)**:
  - **Shell & resilience**: `Navbar.tsx` (tabs, share link export, API settings trigger), `HealthBanner.tsx` (polite collapsible status strip with retry and dismiss), `ErrorBoundary.tsx` (per-tab resettable boundary).
  - **View 1 — Route Workbench**: `OverviewWorkbench.tsx` uses `presets.ts`, `commuteAnalyzer.ts`, and `waterloggingRisk.ts`, and composes `TripPlannerPanel.tsx` (which uses `StationSelect.tsx`, `crowdComfort.ts`, `commuteBrief.ts`, `clipboard.ts`, and `stationSelect.ts`). `StationSelect.tsx` uses `useOutsideClick`.
  - **View 2 — Interactive Map**: `TransitMapView.tsx` renders the schematic network and `WaterloggingLayer.tsx`, with pan/zoom (`mapTransform.ts`), corridor filter toast feedback, and copyable station/link actions.
  - **View 3 — Live Schedules**: `SchedulesView.tsx` provides search, service, track, direction, and crowd filtering (via `crowdComfort.ts`) and notifies `App.tsx` via `onSelectSchedule` to jump to Route Workbench Step 3.
  - **View 4 — Disruption Diff & Simulator**: `DiffSimulatorView.tsx` displays multi-filter matched disruption cards, departure time-shift options, delta-highlighted reroute/schedule lists (`diffSummary.ts`), copyable diff summaries (`clipboard.ts`), and mounts `BestFeederStatusPanel` and `ShareCalendarExport` from `SimulatorVerdictPanel.tsx` (which uses `BestRouteBadges.tsx`, `departureReminder.ts`, `icsExport.ts`, and `useRouteQuerySync.ts`).
  - **View 5 — Status Ping Studio**: `StatusPingView.tsx` formats WhatsApp, Slack, and SMS updates (`statusPing.ts`) with clipboard copy (`clipboard.ts`).
  - **Unmounted components**: `TransitMapCard.tsx` and the full `SimulatorVerdictPanel` default panel export in `SimulatorVerdictPanel.tsx` exist in `src/components/` but are not currently mounted in `App.tsx`.
- **Hooks (`src/hooks/`)**:
  - `useHealthCheck.ts`: Polls `/api/health` every 30s with a 5s timeout, prevents overlapping requests, listens to browser `online`/`offline` events, and distinguishes browser offline, service unavailable, and stale/failed ingestion.
  - `useRouteQuerySync.ts`: Reads and updates `origin`, `dest`, and `time` query params via `window.history.replaceState` and builds share URLs.
  - `useOutsideClick.ts`: Capture-phase `pointerdown` listener guarding `event.target instanceof Node`.
- **Services (`src/services/`)**:
  - `commuteAnalyzer.ts`: Entry points `analyzeCommute` (`analyzeCommuteClient`), `analyzeCommuteLocal`, `testBackendConnection`, `calculateFeederBuffer`, `assessBestFeeders`, `inferTripDirection`, `formatWhatsAppSummary`, `createDepartureReminderIcs`, `normalizeTimeInput`, and `overlapsTravelWindow`.
  - `waterloggingRisk.ts`: Computes static monsoon delay multipliers and hotspot risk (`assessWaterloggingRisk`, `combinedMultiplier`, `monsoonDelayMins`, `getWaterloggingHubInfo`).
  - `cacheStore.ts` & `feedIngestor.ts`: Upstash KV + in-memory TTL cache/rate-limiter and multi-feed RSS/JSON ingestion pipeline. These two modules are **not currently imported** by `api/`, `server.ts`, or `src/App.tsx`.
- **Engine (`src/engine/`)**: `interchangeGraph.ts` defines supported interchange links and the deterministic `calculateTransferBuffer()` heuristic; `multiLegAnalyzer.ts` resolves corridor paths, selects route-appropriate hubs from station order, and returns per-hub transfer details. Local Train schedule rows carry endpoint-inferred route metadata, which the Step 3 planner labels as an inferred corridor path, not a confirmed service itinerary. Explicit route metadata takes precedence; it is labeled confirmed only when its provenance explicitly says `confirmed`. Missing or invalid metadata uses station-based inference.
- **Data (`src/data/`)**: `mumbaiTransitData.ts` (stations, topology, schematic nodes/lines, BEST routes, default packs), `stations.ts` (re-export shim), `presets.ts` (default presets + `localStorage` custom presets), and `waterloggingHotspots.ts` (static curated hotspot list).
- **Shared types (`src/types/commute.ts`)** and **utilities (`src/utils/`)**: Contracts and pure helpers shared across components, hooks, services, and `api/`. Note `src/utils/analyzer.ts` is a thin re-export shim for `src/services/commuteAnalyzer.ts`.

### Actual dependency direction

Dependencies flow mostly top-down from `App.tsx` and `components/` into `hooks/`, `services/`, `data/`, `utils/`, and `types/`. The codebase does not enforce strict architectural lint boundaries — for example, some components import `CORRIDOR_STATIONS`, `SUNDAY_MEGA_BLOCK_PACK`, or formatting helpers from `services/commuteAnalyzer.ts`, and all three `api/` handlers import `src/utils/advisories.ts`.

```mermaid
flowchart TD
    Main["src/main.tsx"] --> App["src/App.tsx"]
    App --> Shell["Navbar / HealthBanner / ErrorBoundary"]
    App --> Views["Workspace Views (1-5)"]
    App --> Hooks["src/hooks/ (health, query sync)"]
    App --> Analyzer["src/services/commuteAnalyzer.ts"]
    Views --> SubUI["Shared Components (TripPlannerPanel, StationSelect, SimulatorVerdictPanel, WaterloggingLayer)"]
    Views --> Hooks
    Views --> Utils["src/utils/"]
    Views --> Data["src/data/"]
    Views --> Analyzer
    Views --> Waterlogging["src/services/waterloggingRisk.ts"]
    Hooks --> Data
    Analyzer --> Waterlogging
    Analyzer --> Data
    Analyzer --> Utils
    Waterlogging --> Data
    App -.->|types| Types["src/types/commute.ts"]
    Views -.->|types| Types
    Analyzer -.->|types| Types
    Server["server.ts (Express)"] --> Analyzer
    Server --> Utils
    Api["api/ (health, ingest, analyze)"] --> Utils
    Ingestor["src/services/feedIngestor.ts (standalone)"] --> Cache["src/services/cacheStore.ts (standalone)"]
    Planner["src/components/TripPlannerPanel.tsx"] --> MultiLeg["src/engine/multiLegAnalyzer.ts"]
    MultiLeg --> Graph["src/engine/interchangeGraph.ts"]
```

---

## 5. Request and Response Lifecycle

### Interactive commute analysis flow

1. The browser loads `index.html`, and `src/main.tsx` mounts `<App />`.
2. `src/App.tsx` initializes route state from URL query parameters (`getInitialRouteState()`), sets defaults (mode `All`, buffer `30`, weather `normal`, `SUNDAY_MEGA_BLOCK_PACK`, `useBackend = false`), and starts `useHealthCheck`.
3. Passive input changes (`modeFilter`, `origin`, `destination`, `travelTime`, `bufferMinutes`, `rawAdvisoriesText`, `weatherMode`) or explicit submissions from `OverviewWorkbench` / `TripPlannerPanel` invoke `handleAnalyze()` in `App.tsx`.
4. `handleAnalyze()` rejects identical origin/destination stations (`areSameStation()`), aborts any previous in-flight request via `AbortController`, increments `latestRequest` to ignore stale responses, and calls `analyzeCommute()` (`analyzeCommuteClient` in `src/services/commuteAnalyzer.ts`).
5. Inside `analyzeCommuteClient()`:
   - **Client-first path (`useBackend === false`)**: Runs `analyzeCommuteLocal()` synchronously in the browser and returns the result with `engineMode: 'Client Preview'`.
   - **Optional backend path (`useBackend === true`)**: Sends `POST ${backendBaseUrl}/api/analyze` with JSON payload (`origin`, `destination`, `departure_time`, `buffer_minutes`, `mode`, `advisories_text`, `tone`, `rain_mode`, `weather_mode`). On success, `normalizeApiResult()` maps snake_case fields (`matched_alerts`, `filtered_noise`, `time_shift_options`, `reroute_options`, `status_ping`, `map_alerts`) to `AnalysisResult` with `engineMode: 'Backend API'`. If the request throws (unless aborted), returns non-OK HTTP status, or omits `monsoon` when `rain_mode` was requested, it warns and falls back to `analyzeCommuteLocal()` with `engineMode: 'fallback'`.
6. `App.tsx` updates `analysisResult`, selects the best `timeShifts` option, sets an initial `selectedTrip` if unset, and (only for explicit user submissions) increments `resultsFocusTrigger` so `OverviewWorkbench` scrolls and focuses the verdict heading.
7. The active workspace tab renders from `analysisResult`.

```mermaid
flowchart TD
    A["Browser loads index.html"] --> B["src/main.tsx mounts App.tsx"]
    B --> C["App.tsx initializes state & URL query"]
    C --> D["User edits inputs or submits in OverviewWorkbench"]
    D --> E{"Same origin and destination?"}
    E -->|Yes| F["Abort active request & stop loading"]
    E -->|No| G["Abort prior request & call analyzeCommute()"]
    G --> H{"useBackend enabled?"}
    H -->|No| I["Run analyzeCommuteLocal() in browser"]
    H -->|Yes| J["POST /api/analyze"]
    J --> K{"Response OK and valid?"}
    K -->|Yes| L["normalizeApiResult() -> Backend API"]
    K -->|No or failed| M{"Request aborted?"}
    M -->|Yes| N["Ignore stale request"]
    M -->|No| O["Fallback to analyzeCommuteLocal() -> fallback"]
    I --> P["Update analysisResult in App.tsx"]
    L --> P
    O --> P
    P --> Q["Render active workspace view"]
```

### Backend implementation distinction

The repository contains **two distinct backend implementations** with **different response contracts**. Do not assume they are interchangeable.

#### Express server (`server.ts`)

Used by `npm run dev` and `npm start` (`tsx server.ts`). `createApp()` configures `express.json({ limit: '1mb' })` and mounts Vite in `middlewareMode: true` (SPA mode) on `PORT` (default `3000`):

- **`GET /api/health`**: Returns HTTP `200` with `{ "status": "healthy" }`. Does **not** include ingestion metadata (`lastIngestStatus`, `cacheAgeSeconds`, etc.).
- **`POST /api/analyze`**: Validates `origin`, `destination` (non-empty and distinct), `departure_time` (normalized via `normalizeClockInput` and `parseClock`), `buffer_minutes` (integer `0–240`), `mode` (`All` | `Train` | `BEST`), `track_preference` (`FAST` | `SLOW` | `ALL`), `advisories_text` (string), `rain_mode` (boolean), and `weather_mode` (`normal` | `light_rain` | `heavy_rain`). Returns HTTP `400` `{ error }` on invalid input, or HTTP `200` with `analyzeCommuteLocal()` output remapped to `departureTime`, `matched_alerts`, `filtered_noise`, `time_shift_options`, `reroute_options`, `status_ping`, `map_alerts`, plus remaining `AnalysisResult` fields.

#### Vercel serverless API (`api/` and `vercel.json`)

None of the three handlers under `api/` checks `req.method`, so each accepts any HTTP method at runtime. In production on Vercel, `vercel.json` schedules `/api/ingest` (invoked by Vercel Cron via `GET`).

| Route & file | HTTP method handling | Actual behavior & response contract |
| --- | --- | --- |
| `/api/health` (`api/health.ts`) | Any HTTP method (no `req.method` check; client polls with `GET`) | Reads `getCacheState()` from `api/ingest.ts`. Returns HTTP `200`, `Cache-Control: no-store`, and `{ status: "ok", cacheAgeSeconds, lastIngestStatus, activeIncidentCount, lastIngestIST }`. |
| `/api/ingest` (`api/ingest.ts`) | Any HTTP method (no `req.method` check; Vercel Cron invokes `GET` at `0 0 * * *`) | Checks optional `Authorization: Bearer ${INGEST_CRON_SECRET}` (`401` if mismatched), calls `runIngestion()`, returns HTTP `200`, `Cache-Control: s-maxage=60, stale-while-revalidate=300`, and `{ status, count, updatedAtIST }`. |
| `/api/analyze` (`api/analyze.ts`) | Any HTTP method (no `req.method` check) | **Does not run commute analysis.** Enforces an in-memory per-IP limit (`30` requests / `60_000` ms, returning `429` on overflow), triggers `runIngestion()` if cache age exceeds 5 minutes, and returns HTTP `200`, `Cache-Control: s-maxage=30, stale-while-revalidate=120`, and `{ status: "ok", advisories, cacheStatus, updatedAtIST }`. |

> Because `api/analyze.ts` returns cached advisories rather than an `AnalysisResult` payload, enabling `useBackend` against a deployment using only `api/analyze.ts` would not satisfy `analyzeCommuteClient()`'s expected `POST /api/analyze` contract.

---

## 6. Data Ingestion and Cache Lifecycle

Feed ingestion is separate from interactive client-side commute analysis:

### Active Vercel ingestion path (`api/ingest.ts`, `api/health.ts`, `api/analyze.ts`)

1. **Trigger**: Vercel Cron invokes `/api/ingest` daily (`0 0 * * *` in `vercel.json`), or `api/analyze.ts` invokes `runIngestion()` when the in-memory cache is older than 5 minutes (`5 * 60_000` ms). An in-flight promise (`inflightIngest`) deduplicates concurrent runs within the same runtime instance.
2. **Authorization**: `api/ingest.ts` checks `Authorization: Bearer ${process.env.INGEST_CRON_SECRET}` only when `INGEST_CRON_SECRET` is configured. The browser does **not** call `/api/ingest`.
3. **Feed fetch & normalization**: If `process.env.AURA_ADVISORY_FEED_URL` is set, `runIngestion()` fetches it with a 5s timeout, normalizes entries into `NormalizedAdvisory`, and deduplicates using `deduplicateAdvisories()` from `src/utils/advisories.ts`. Without `AURA_ADVISORY_FEED_URL`, it retains/deduplicates the existing cache seeded with `DEFAULT_SNAPSHOT`.
4. **Storage & failure behavior**: The cache is a module-level in-memory `AdvisoryCache` object (`advisories`, `lastIngestMs`, `lastIngestStatus`, `lastError?`). On fetch failure, previously cached advisories are kept and `lastIngestStatus` is set to `'stale'`.
5. **Health monitoring**: `src/hooks/useHealthCheck.ts` polls `/api/health` every 30s (5s timeout) and listens to browser `online`/`offline` events. When `api/health.ts` responds with HTTP `200` and `lastIngestStatus: 'stale'` or `'error'`, `HealthBanner.tsx` displays an outdated-data warning without treating it as a network outage.

```mermaid
flowchart TD
    Cron["Vercel Cron (0 0 * * *)"] --> Ingest["api/ingest.ts handler"]
    ApiAnalyze["api/analyze.ts"] --> Age{"Cache age > 5 min?"}
    Age -->|Yes| Run["runIngestion() (deduped via inflightIngest)"]
    Age -->|No| Serve["Return cached advisories"]
    Ingest --> Auth{"INGEST_CRON_SECRET valid?"}
    Auth -->|No| Unauth["HTTP 401 Unauthorized"]
    Auth -->|Yes| Run
    Run --> Env{"AURA_ADVISORY_FEED_URL set?"}
    Env -->|No| Snap["Deduplicate in-memory snapshot -> status: ok"]
    Env -->|Yes| Fetch["Fetch upstream feed (5s timeout)"]
    Fetch -->|OK| Norm["Normalize & deduplicate -> status: ok"]
    Fetch -->|Error or timeout| Stale["Retain prior cache -> status: stale"]
    Norm --> Mem["Module-level in-memory AdvisoryCache"]
    Snap --> Mem
    Stale --> Mem
    Mem --> Serve
    Mem --> Health["api/health.ts"]
    Health --> Hook["useHealthCheck.ts (30s poll)"]
    Hook --> Banner["HealthBanner.tsx"]
```

### Standalone KV cache & multi-feed pipeline (`src/services/cacheStore.ts`, `src/services/feedIngestor.ts`)

The repository also contains a second, currently unwired ingestion/cache layer (`cacheStore.ts` + `feedIngestor.ts`). It supports Upstash REST KV (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) with a 30s circuit breaker and in-memory TTL fallback (`CACHE_TTL_SECONDS`, default `600`), sliding-window rate limiting (`RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_WINDOW_SECONDS`), and multi-feed RSS/JSON parsing (`TRANSIT_FEED_URLS`) with `CURATED_BASELINE` fallback. Neither `api/` nor `server.ts` currently imports these modules.

---

## 7. Where Should My Change Go?

| Contributor task | Correct location |
| --- | --- |
| Workspace layout, tab navigation, keyboard shortcuts, or global analysis state | `src/App.tsx`, `src/components/Navbar.tsx`, `src/utils/workspaceAccessibility.ts` |
| UI component or workspace view change | `src/components/` (e.g., `OverviewWorkbench.tsx`, `TripPlannerPanel.tsx`, `TransitMapView.tsx`, `SchedulesView.tsx`, `DiffSimulatorView.tsx`, `StatusPingView.tsx`) |
| Connectivity banner or health polling | `src/components/HealthBanner.tsx`, `src/hooks/useHealthCheck.ts` |
| Commute analysis, advisory matching, feeder assessment, or ICS/WhatsApp helpers | `src/services/commuteAnalyzer.ts` |
| Monsoon waterlogging risk scoring or hub buffer tooltips | `src/services/waterloggingRisk.ts` |
| Cross-corridor interchange graph or multi-leg splitter | `src/engine/interchangeGraph.ts`, `src/engine/multiLegAnalyzer.ts` |
| Station lists, corridors, schematic map nodes, BEST routes, or default advisory packs | `src/data/mumbaiTransitData.ts` (re-exported by `src/data/stations.ts`) |
| Commute presets and `localStorage` persistence | `src/data/presets.ts` |
| Static waterlogging hotspot definitions | `src/data/waterloggingHotspots.ts` |
| Reusable React browser hooks (outside click, URL query sync, health check) | `src/hooks/` |
| Express routes, validation, or dev middleware | `server.ts` |
| Vercel serverless endpoints or cron schedule | `api/analyze.ts`, `api/health.ts`, `api/ingest.ts`, `vercel.json` |
| Formatting, parsing, validation, clipboard, or map-transform helpers | `src/utils/` (e.g., `timeParser.ts`, `stationSelect.ts`, `diffSummary.ts`, `crowdComfort.ts`, `commuteBrief.ts`, `statusPing.ts`, `clipboard.ts`) |
| Shared TypeScript interfaces and union types | `src/types/commute.ts` |
| Automated unit, API, or component tests | `tests/*.test.ts` |
| Architecture and contributor documentation | `docs/ARCHITECTURE.md`, `README.md`, `CONTRIBUTING.md` |

> **Rule of thumb:** Prefer modifying the existing responsible module over introducing a new abstraction or duplicating existing logic.

---

## 8. Development Setup and Commands

All scripts below are verified directly against `package.json`:

| Command | Underlying script | When to use & caveats |
| --- | --- | --- |
| `npm install` | *(npm built-in)* | Install dependencies from `package-lock.json` after cloning. |
| `npm run dev` | `tsx server.ts` | Start the local Express + Vite SPA dev server on `http://localhost:3000` (override port with `PORT`). Set `DISABLE_HMR=true` to disable Vite HMR/file watching. |
| `npm start` | `tsx server.ts` | Runs the same Express + Vite entry point as `npm run dev`. |
| `npm test` | `tsx --test tests/*.test.ts` | Run all automated test suites in `tests/` using Node's built-in test runner via `tsx`. |
| `npm run lint` | `tsc --noEmit` | Type-check the TypeScript project without emitting files. **This is TypeScript checking via `tsc --noEmit`, not ESLint.** |
| `npm run build` | `vite build` | Build the production frontend bundle into `dist/` (also copies `src/assets/` if present). |
| `npm run preview` | `vite preview` | Preview the built `dist/` bundle locally without Express API routes. |
| `npm run clean` | `rm -rf dist server.js` | Remove build artifacts (POSIX `rm`; on Windows PowerShell use `Remove-Item`). |

---

## 9. Testing Strategy

- **Runner & command**: `npm test` runs `tsx --test tests/*.test.ts` (22 test files, using `node:test` and `node:assert/strict`).
- **Pure logic & service unit tests**: Cover clock parsing, advisory matching, waterlogging scoring, crowd comfort, diff summaries, commute briefs, status pings, clipboard fallback, ICS export, station filtering, map transforms, and workspace accessibility helpers.
- **API & cancellation tests**: `tests/analyzeApi.test.ts` exercises Express routes in `server.ts`, and `tests/analyzeCancellation.test.ts` verifies abort behavior in `analyzeCommuteClient()`.
- **Component & DOM tests**: Files such as `tests/healthCheck.test.ts`, `tests/diffSummary.test.ts`, `tests/disruptionFilters.test.ts`, `tests/errorBoundary.test.ts`, `tests/formatCount.test.ts`, `tests/plannerEnterSubmit.test.ts`, `tests/scheduleFilters.test.ts`, `tests/stationSelect.test.ts`, `tests/transitMapFeedback.test.ts`, and `tests/waterlogging.test.ts` use `jsdom` and/or `react-dom` (`createRoot` / `renderToStaticMarkup`).
- **Regression tests**: Bug fixes should add focused assertions in the corresponding `tests/*.test.ts` file rather than modifying unrelated suites.
- **Documentation-only changes**: Verify paths, scripts, endpoints, links, Mermaid syntax, `git diff --check`, `git diff --stat`, and `git status --short`. When `node_modules` is present, also run `npm test`, `npm run lint`, and `npm run build`.

---

## 10. Contribution Workflow

1. Read the assigned GitHub issue and its acceptance criteria.
2. Sync with `upstream/main` and create an isolated feature branch or git worktree.
3. Inspect the existing implementation before editing.
4. Keep changes strictly scoped to the issue and avoid unnecessary refactors.
5. Add or update focused tests when changing application behavior.
6. Run applicable checks (`npm test`, `npm run lint`, `npm run build`, `git diff --check`).
7. Review `git status` and `git diff` to confirm only intended files changed.
8. Open a descriptive pull request linked to the issue and address review feedback.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the full project contribution policy, WOCS guidelines, and AI-usage requirements.

---

## 11. Architectural Notes and Caveats

- **Express vs. Vercel contract divergence**: `server.ts` implements `POST /api/analyze` returning full `AnalysisResult` fields and `GET /api/health` returning `{ status: 'healthy' }`. Under `api/`, `api/analyze.ts` returns cached advisories (`{ status, advisories, cacheStatus, updatedAtIST }`), and `api/health.ts` includes ingestion metadata (`lastIngestStatus`, `cacheAgeSeconds`, `activeIncidentCount`, `lastIngestIST`).
- **In-memory serverless state**: `api/ingest.ts` stores its advisory cache and `api/analyze.ts` stores its IP rate-limit map in module-level memory. State resets on cold starts and is not shared across serverless instances.
- **Standalone modules**: `src/services/cacheStore.ts`, `src/services/feedIngestor.ts`, and `src/components/TransitMapCard.tsx` are not currently wired into `App.tsx`, `server.ts`, or `api/`. Multi-leg transfer analysis is wired into the selected-Train journey summary in `TripPlannerPanel.tsx`; its duration is added to the Step 3 estimate without changing the existing schedule duration.
- **Environment variable naming discrepancy**: `.env.example` and `README.md` list `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `TRANSIT_FEED_URLS`, `CACHE_TTL_SECONDS`, `RATE_LIMIT_MAX_REQUESTS`, and `RATE_LIMIT_WINDOW_SECONDS` (read by the standalone `cacheStore.ts`/`feedIngestor.ts` modules), plus `CRON_SECRET` (not currently read in `src/`, `server.ts`, or `api/`). By contrast, the active Vercel handlers in `api/` read `AURA_ADVISORY_FEED_URL` and `INGEST_CRON_SECRET`.
- **Static fallback & heuristics**: Crowd comfort (`src/utils/crowdComfort.ts`) and monsoon waterlogging risk (`src/data/waterloggingHotspots.ts`, `src/services/waterloggingRisk.ts`) use deterministic static heuristics — not live sensor or flood feeds.
- **Existing coupling**: `src/services/commuteAnalyzer.ts` re-exports datasets and helpers from `src/data/mumbaiTransitData.ts`, and `src/utils/advisories.ts` is shared across `api/ingest.ts`, `api/health.ts`, and `api/analyze.ts`. Avoid breaking these shared contracts when refactoring.
- **CI workflows**: `.github/workflows/` currently contains only `auto-claim.yml`; automated test, lint, and build checks are run locally.
